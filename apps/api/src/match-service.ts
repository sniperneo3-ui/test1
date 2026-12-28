import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CATEGORY_COIN_COSTS } from '@trivia-duel/shared';
import type {
  AnswerResultDTO,
  ClientQuestionDTO,
  CreateMatchDTO,
  LifelineDTO,
  LifelineType,
  MatchDTO,
  MatchMode,
  MatchResultDTO
} from '@trivia-duel/shared';
import {
  answerScore,
  DAILY_FREE_MATCH_LIMIT,
  DUEL_DURATION_MS,
  getTehranDayKey,
  isSubmissionExpired,
  MATCH_ENERGY_COST,
  MATCH_ROUNDS,
  NETWORK_GRACE_MS,
  questionForCategory,
  QUESTION_BANK
} from './duel.ts';

type MatchErrorCode =
  | 'INVALID'
  | 'EXPIRED_SUBMISSION'
  | 'DUPLICATE_SUBMISSION'
  | 'INSUFFICIENT_ENERGY'
  | 'INSUFFICIENT_COINS'
  | 'DAILY_LIMIT_REACHED'
  | 'ITEM_LOCKED'
  | 'NOT_FOUND'
  | 'ACCOUNT_CONFLICT';

export class MatchServiceError extends Error {
  readonly code: MatchErrorCode;
  readonly status: number;

  constructor(code: MatchErrorCode, status: number, message: string) {
    super(message);
    this.name = 'MatchServiceError';
    this.code = code;
    this.status = status;
  }
}

interface MatchRow {
  id: string;
  creator_id: string;
  mode: MatchMode;
  category_id: string;
  status: MatchDTO['status'];
  round_number: number;
  total_rounds: number;
  invite_code: string | null;
  result: unknown;
}

interface RoundRow {
  id: string;
  player_id: string;
  question_id: string;
  issued_at: Date;
  deadline_at: Date;
  used_lifelines: LifelineType[];
}

const REACTIONS = new Set(['👍', '🔥', '👏', '😂']);
const LIFELINE_TYPES = new Set<LifelineType>(['fifty', 'extra_time', 'skip']);

function assertKey(key: string): void {
  if (key.length < 8 || key.length > 128) {
    throw new MatchServiceError('INVALID', 400, 'A valid X-Idempotency-Key is required.');
  }
}

function getErrorMessage(code: string): string {
  if (code === 'INSUFFICIENT_ENERGY') return 'Insufficient energy.';
  if (code === 'INSUFFICIENT_COINS') return 'Insufficient coins for this category.';
  if (code === 'DAILY_LIMIT_REACHED') return 'Daily match limit reached.';
  if (code === 'EXPIRED_SUBMISSION') return 'The answer deadline has passed.';
  if (code === 'DUPLICATE_SUBMISSION') return 'This round has already been submitted.';
  if (code === 'ITEM_LOCKED') return 'This avatar item is not owned.';
  if (code === 'ACCOUNT_CONFLICT') return 'The invite is not available to this account.';
  return 'The match request is invalid.';
}

function fail(code: MatchErrorCode, status = 400): never {
  throw new MatchServiceError(code, status, getErrorMessage(code));
}

async function addInboxEvent(client: PoolClient, playerId: string, type: string): Promise<void> {
  await client.query(
    'INSERT INTO inbox (id,player_id,type) VALUES ($1,$2,$3)',
    [randomUUID(), playerId, type]
  );
}

async function chargeEntry(
  client: PoolClient,
  playerId: string,
  key: string,
  now: number,
  categoryId: string
): Promise<void> {
  const dayKey = getTehranDayKey(now);
  const coinCost = CATEGORY_COIN_COSTS[categoryId] ?? 0;
  const response = await client.query<{
    energy: number; max_energy: number; coins: number; matches_used_today: number;
    daily_limit: number; last_reset_key: string;
  }>(
    'SELECT energy,max_energy,coins,matches_used_today,daily_limit,last_reset_key::text FROM players WHERE id = $1 FOR UPDATE',
    [playerId]
  );
  const player = response.rows[0];
  if (!player) fail('NOT_FOUND', 404);
  if (player.last_reset_key !== dayKey) {
    await client.query(
      'UPDATE players SET energy = max_energy, matches_used_today = 0, last_reset_key = $2 WHERE id = $1',
      [playerId, dayKey]
    );
    player.energy = player.max_energy;
    player.matches_used_today = 0;
  }
  if (player.matches_used_today >= player.daily_limit) fail('DAILY_LIMIT_REACHED', 403);
  if (player.energy < MATCH_ENERGY_COST) fail('INSUFFICIENT_ENERGY', 403);
  if (player.coins < coinCost) fail('INSUFFICIENT_COINS', 403);
  await client.query(
    `INSERT INTO economy_ledger (player_id,idempotency_key,entry_type,energy_delta,coin_delta)
     VALUES ($1,$2,'match_start',$3,$4)`,
    [playerId, key, -MATCH_ENERGY_COST, -coinCost]
  );
  await client.query(
    'UPDATE players SET energy = energy - $2, coins = coins - $3, matches_used_today = matches_used_today + 1 WHERE id = $1',
    [playerId, MATCH_ENERGY_COST, coinCost]
  );
}

async function insertRound(
  client: PoolClient,
  matchId: string,
  categoryId: string,
  roundNumber: number,
  playerId: string,
  now: number
): Promise<void> {
  const question = questionForCategory(categoryId, roundNumber, matchId);
  const issuedAt = new Date(now);
  const deadlineAt = new Date(now + DUEL_DURATION_MS);
  await client.query(
    `INSERT INTO duel_rounds
      (id,player_id,question_id,correct_option_id,issued_at,deadline_at,answer_explanation,
       match_id,round_number,category_id,used_lifelines)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,'[]'::jsonb)`,
    [randomUUID(), playerId, question.id, question.correctOptionId, issuedAt, deadlineAt,
      JSON.stringify(question.explanation), matchId, roundNumber, categoryId]
  );
}

async function insertCurrentRounds(client: PoolClient, match: MatchRow, now: number): Promise<void> {
  const participants = await client.query<{ player_id: string }>(
    'SELECT player_id FROM match_participants WHERE match_id = $1 ORDER BY player_id',
    [match.id]
  );
  for (const participant of participants.rows) {
    await insertRound(client, match.id, match.category_id, match.round_number, participant.player_id, now);
  }
}

async function roundAndQuestion(
  client: PoolClient,
  match: MatchRow,
  playerId: string
): Promise<{ question?: ClientQuestionDTO; round?: RoundRow; answered: boolean; disabledOptionIds: string[] }> {
  const current = await client.query<RoundRow>(
    `SELECT id,player_id,question_id,issued_at,deadline_at,used_lifelines
     FROM duel_rounds WHERE match_id = $1 AND round_number = $2 AND player_id = $3`,
    [match.id, match.round_number, playerId]
  );
  const round = current.rows[0];
  if (!round) return { answered: false, disabledOptionIds: [] };
  const question = QUESTION_BANK.find((item) => item.id === round.question_id);
  if (!question) throw new Error(`Question ${round.question_id} is missing from the question bank.`);
  const submitted = await client.query(
    'SELECT 1 FROM answer_submissions WHERE round_id = $1 AND player_id = $2',
    [round.id, playerId]
  );
  const disabledOptionIds = round.used_lifelines.includes('fifty')
    ? question.options.filter((option) => option.id !== question.correctOptionId).slice(0, 2).map((option) => option.id)
    : [];
  return {
    round,
    answered: submitted.rowCount === 1,
    disabledOptionIds,
    question: {
      matchId: match.id,
      roundId: round.id,
      roundNumber: match.round_number,
      categoryId: match.category_id,
      questionId: question.id,
      text: question.text,
      options: question.options,
      deadlineAtMs: round.deadline_at.getTime(),
      durationMs: round.deadline_at.getTime() - round.issued_at.getTime()
    }
  };
}

async function buildResult(client: PoolClient, match: MatchRow, playerId: string): Promise<MatchResultDTO> {
  const participants = await client.query<{ player_id: string; score: number }>(
    'SELECT player_id,score FROM match_participants WHERE match_id = $1 ORDER BY player_id',
    [match.id]
  );
  const own = participants.rows.find((row) => row.player_id === playerId);
  if (!own) fail('ACCOUNT_CONFLICT', 403);
  const opponent = participants.rows.find((row) => row.player_id !== playerId);
  const ownScore = own.score;
  const opponentScore = opponent?.score ?? 0;
  const winner = ownScore === opponentScore ? 'draw' : ownScore > opponentScore ? 'player' : 'opponent';
  const breakdown = await client.query<{ round_number: number; player_id: string; score: number }>(
    `SELECT dr.round_number, a.player_id, a.score_delta AS score
     FROM answer_submissions a JOIN duel_rounds dr ON dr.id = a.round_id
     WHERE dr.match_id = $1 ORDER BY dr.round_number, a.player_id`,
    [match.id]
  );
  const rounds = Array.from({ length: match.total_rounds }, (_, index) => {
    const roundNumber = index + 1;
    const roundScores = breakdown.rows.filter((row) => row.round_number === roundNumber);
    return {
      roundNumber,
      playerScore: roundScores.find((row) => row.player_id === playerId)?.score ?? 0,
      opponentScore: opponent ? roundScores.find((row) => row.player_id === opponent.player_id)?.score ?? 0 : 0
    };
  });
  const ranked = match.mode === 'ranked';
  const xpDelta = !ranked ? 0 : winner === 'draw' ? 75 : winner === 'player' ? 150 : 50;
  const coinDelta = !ranked ? 0 : winner === 'draw' ? 5 : winner === 'player' ? 10 : 2;
  return {
    matchId: match.id,
    mode: match.mode,
    winner,
    playerScore: ownScore,
    opponentScore,
    xpDelta,
    coinDelta,
    ranked,
    rounds
  };
}

async function finishMatch(client: PoolClient, match: MatchRow): Promise<void> {
  const participants = await client.query<{ player_id: string; score: number }>(
    'SELECT player_id,score FROM match_participants WHERE match_id = $1',
    [match.id]
  );
  const high = Math.max(...participants.rows.map((participant) => participant.score));
  const low = Math.min(...participants.rows.map((participant) => participant.score));
  for (const participant of participants.rows) {
    const ranked = match.mode === 'ranked';
    const ownWin = participant.score === high && high !== low;
    const draw = high === low;
    const xpDelta = !ranked ? 0 : draw ? 75 : ownWin ? 150 : 50;
    const coinDelta = !ranked ? 0 : draw ? 5 : ownWin ? 10 : 2;
    const reward = await client.query(
      `INSERT INTO economy_ledger
        (player_id,idempotency_key,entry_type,coin_delta,result)
       VALUES ($1,$2,'match_reward',$3,$4::jsonb)
       ON CONFLICT (player_id,idempotency_key) DO NOTHING
       RETURNING id`,
      [
        participant.player_id,
        `match-reward:${match.id}`,
        coinDelta,
        JSON.stringify({ matchId: match.id, xpDelta, coinDelta })
      ]
    );
    if (reward.rowCount !== 1) continue;
    await client.query(
      `UPDATE players SET xp = xp + $2, level = 1 + ((xp + $2) / 1000),
       coins = coins + $3,
       wins = wins + $4, losses = losses + $5 WHERE id = $1`,
      [participant.player_id, xpDelta, coinDelta, ranked && ownWin ? 1 : 0, ranked && !ownWin && !draw ? 1 : 0]
    );
    await addInboxEvent(client, participant.player_id, 'match_finished');
  }
  await client.query(
    "UPDATE game_matches SET status = 'completed', completed_at = now(), updated_at = now() WHERE id = $1",
    [match.id]
  );
}

async function advanceIfReady(client: PoolClient, match: MatchRow, now: number): Promise<void> {
  if (match.status !== 'active') return;
  const rounds = await client.query<RoundRow>(
    `SELECT id,player_id,question_id,issued_at,deadline_at,used_lifelines
     FROM duel_rounds WHERE match_id = $1 AND round_number = $2 FOR UPDATE`,
    [match.id, match.round_number]
  );
  if (rounds.rows.length === 0) return;
  const participants = await client.query<{ player_id: string }>(
    'SELECT player_id FROM match_participants WHERE match_id = $1',
    [match.id]
  );
  const latestDeadline = Math.max(...rounds.rows.map((round) => round.deadline_at.getTime()));
  if (now > latestDeadline + NETWORK_GRACE_MS) {
    for (const round of rounds.rows) {
      await client.query(
        `INSERT INTO answer_submissions (round_id,player_id,selected_option_id,score_delta,submitted_at)
         VALUES ($1,$2,'__expired__',0,to_timestamp($3 / 1000.0))
         ON CONFLICT (round_id,player_id) DO NOTHING`,
        [round.id, round.player_id, now]
      );
    }
  }
  const submitted = await client.query(
    `SELECT count(*)::int AS count FROM answer_submissions a
     JOIN duel_rounds d ON d.id = a.round_id WHERE d.match_id = $1 AND d.round_number = $2`,
    [match.id, match.round_number]
  );
  if (submitted.rows[0].count < participants.rows.length) return;
  await client.query(
    'UPDATE duel_rounds SET closed_at = now() WHERE match_id = $1 AND round_number = $2',
    [match.id, match.round_number]
  );
  if (match.round_number >= match.total_rounds) {
    await finishMatch(client, match);
    return;
  }
  const nextRound = match.round_number + 1;
  await client.query(
    'UPDATE game_matches SET round_number = $2, updated_at = now() WHERE id = $1',
    [match.id, nextRound]
  );
  match.round_number = nextRound;
  await insertCurrentRounds(client, match, now);
}

async function toMatchDTO(client: PoolClient, match: MatchRow, playerId: string): Promise<MatchDTO> {
  const own = await client.query<{ score: number }>(
    'SELECT score FROM match_participants WHERE match_id = $1 AND player_id = $2',
    [match.id, playerId]
  );
  if (!own.rows[0]) fail('ACCOUNT_CONFLICT', 403);
  const opponent = await client.query<{ score: number }>(
    'SELECT score FROM match_participants WHERE match_id = $1 AND player_id <> $2 LIMIT 1',
    [match.id, playerId]
  );
  const dto: MatchDTO = {
    id: match.id,
    mode: match.mode,
    status: match.status,
    categoryId: match.category_id,
    roundNumber: match.round_number,
    totalRounds: match.total_rounds,
    playerScore: own.rows[0].score,
    opponentScore: opponent.rows[0]?.score ?? 0,
    waitingForOpponent: match.status === 'waiting'
  };
  if (match.status === 'waiting' && match.mode === 'friend' && match.creator_id === playerId && match.invite_code) {
    dto.inviteCode = match.invite_code;
  }
  if (match.status === 'active') {
    const round = await roundAndQuestion(client, match, playerId);
    dto.question = round.question;
    dto.answeredCurrentRound = round.answered;
    dto.disabledOptionIds = round.disabledOptionIds;
    dto.usedLifelines = round.round?.used_lifelines ?? [];
  }
  if (match.status === 'completed') dto.result = await buildResult(client, match, playerId);
  return dto;
}

async function lockedMatch(client: PoolClient, matchId: string, playerId: string): Promise<MatchRow> {
  const result = await client.query<MatchRow>(
    `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result
     FROM game_matches WHERE id = $1 OR invite_code = $1 FOR UPDATE`,
    [matchId]
  );
  const match = result.rows[0];
  if (!match) fail('NOT_FOUND', 404);
  const participant = await client.query(
    'SELECT 1 FROM match_participants WHERE match_id = $1 AND player_id = $2',
    [match.id, playerId]
  );
  if (participant.rowCount !== 1) fail('ACCOUNT_CONFLICT', 403);
  return match;
}

export async function createMatch(
  pool: Pool,
  playerId: string,
  input: CreateMatchDTO,
  idempotencyKey: string,
  now = Date.now()
): Promise<MatchDTO> {
  assertKey(idempotencyKey);
  if (!['ranked', 'practice', 'friend'].includes(input.mode)
    || !QUESTION_BANK.some((question) => question.categoryId === input.categoryId)) fail('INVALID');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (input.mode === 'ranked') await client.query("SELECT pg_advisory_xact_lock(hashtext('trivia-duel-ranked-queue'), 1)");
    const prior = await client.query<{ match_id: string }>(
      'SELECT match_id FROM match_participants WHERE player_id = $1 AND request_key = $2',
      [playerId, idempotencyKey]
    );
    if (prior.rows[0]) {
      const match = await lockedMatch(client, prior.rows[0].match_id, playerId);
      const dto = await toMatchDTO(client, match, playerId);
      await client.query('COMMIT');
      return dto;
    }
    if (input.opponentId) {
      if (input.opponentId === playerId) fail('ACCOUNT_CONFLICT', 409);
      const invited = await client.query('SELECT 1 FROM players WHERE id = $1', [input.opponentId]);
      if (invited.rowCount !== 1) fail('NOT_FOUND', 404);
    }
    if (input.mode !== 'practice') await chargeEntry(client, playerId, idempotencyKey, now, input.categoryId);
    else {
      const exists = await client.query('SELECT 1 FROM players WHERE id = $1', [playerId]);
      if (exists.rowCount !== 1) fail('NOT_FOUND', 404);
    }

    let queued: MatchRow | undefined;
    if (input.mode === 'ranked') {
      const candidate = await client.query<MatchRow>(
        `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result
         FROM game_matches WHERE mode = 'ranked' AND status = 'waiting' AND creator_id <> $1 AND category_id = $2
         ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [playerId, input.categoryId]
      );
      queued = candidate.rows[0];
    }
    if (queued) {
      const partner = await client.query(
        'SELECT 1 FROM match_participants WHERE match_id = $1 AND player_id = $2',
        [queued.id, playerId]
      );
      if (partner.rowCount) fail('ACCOUNT_CONFLICT', 409);
      await client.query(
        'INSERT INTO match_participants (match_id,player_id,request_key) VALUES ($1,$2,$3)',
        [queued.id, playerId, idempotencyKey]
      );
      await client.query(
        "UPDATE game_matches SET status = 'active', updated_at = now() WHERE id = $1",
        [queued.id]
      );
      queued.status = 'active';
      await client.query(
        'UPDATE game_matches SET round_number = 1 WHERE id = $1',
        [queued.id]
      );
      queued.round_number = 1;
      await insertCurrentRounds(client, queued, now);
      const dto = await toMatchDTO(client, queued, playerId);
      await client.query('COMMIT');
      return dto;
    }

    const id = randomUUID();
    const status: MatchDTO['status'] = input.mode === 'practice' ? 'active' : 'waiting';
    const inviteCode = input.mode === 'friend' ? randomUUID().replace(/-/g, '').slice(0, 12) : null;
    const created = await client.query<MatchRow>(
      `INSERT INTO game_matches
       (id,creator_id,invited_player_id,mode,category_id,status,round_number,total_rounds,invite_code)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result`,
       [id, playerId, input.opponentId ?? null, input.mode, input.categoryId, status, input.mode === 'practice' ? 1 : 0, MATCH_ROUNDS, inviteCode]
    );
    const match = created.rows[0];
    await client.query(
      'INSERT INTO match_participants (match_id,player_id,request_key) VALUES ($1,$2,$3)',
      [id, playerId, idempotencyKey]
    );
    if (input.mode === 'friend' && input.opponentId) {
      await addInboxEvent(client, input.opponentId, 'friend_invite');
    }
    if (input.mode === 'practice') await insertCurrentRounds(client, match, now);
    const dto = await toMatchDTO(client, match, playerId);
    await client.query('COMMIT');
    return dto;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function joinMatch(
  pool: Pool,
  playerId: string,
  matchId: string,
  idempotencyKey: string,
  now = Date.now()
): Promise<MatchDTO> {
  assertKey(idempotencyKey);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prior = await client.query<{ match_id: string }>(
      'SELECT match_id FROM match_participants WHERE player_id = $1 AND request_key = $2',
      [playerId, idempotencyKey]
    );
    if (prior.rows[0]) {
      const existing = await lockedMatch(client, prior.rows[0].match_id, playerId);
      const dto = await toMatchDTO(client, existing, playerId);
      await client.query('COMMIT');
      return dto;
    }
    const matchResult = await client.query<MatchRow & { invited_player_id: string | null }>(
      `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result,invited_player_id
       FROM game_matches WHERE id = $1 OR invite_code = $1 FOR UPDATE`,
      [matchId]
    );
    const match = matchResult.rows[0];
    if (!match) fail('NOT_FOUND', 404);
    if (match.status !== 'waiting' || match.mode === 'practice') fail('ACCOUNT_CONFLICT', 409);
    if (match.creator_id === playerId || (match.invited_player_id && match.invited_player_id !== playerId)) fail('ACCOUNT_CONFLICT', 403);
    await chargeEntry(client, playerId, idempotencyKey, now, match.category_id);
    await client.query(
      'INSERT INTO match_participants (match_id,player_id,request_key) VALUES ($1,$2,$3)',
      [match.id, playerId, idempotencyKey]
    );
    await client.query(
      "UPDATE game_matches SET status = 'active', round_number = 1, updated_at = now() WHERE id = $1",
      [match.id]
    );
    match.status = 'active';
    match.round_number = 1;
    await insertCurrentRounds(client, match, now);
    const dto = await toMatchDTO(client, match, playerId);
    await client.query('COMMIT');
    return dto;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getMatch(pool: Pool, matchId: string, playerId: string, now = Date.now()): Promise<MatchDTO> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const match = await lockedMatch(client, matchId, playerId);
    await advanceIfReady(client, match, now);
    const fresh = await client.query<MatchRow>(
      `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result
       FROM game_matches WHERE id = $1`,
      [match.id]
    );
    const dto = await toMatchDTO(client, fresh.rows[0], playerId);
    await client.query('COMMIT');
    return dto;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function submitMatchAnswer(
  pool: Pool,
  playerId: string,
  input: { matchId: string; roundId: string; questionId: string; selectedOptionId: string },
  now = Date.now()
): Promise<AnswerResultDTO> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const match = await lockedMatch(client, input.matchId, playerId);
    if (match.status !== 'active') fail('INVALID', 409);
    const roundResult = await client.query<RoundRow & { correct_option_id: string }>(
      `SELECT id,player_id,question_id,correct_option_id,issued_at,deadline_at,used_lifelines
       FROM duel_rounds WHERE id = $1 AND match_id = $2 AND player_id = $3 FOR UPDATE`,
      [input.roundId, match.id, playerId]
    );
    const round = roundResult.rows[0];
    if (!round || round.question_id !== input.questionId) fail('INVALID');
    const question = QUESTION_BANK.find((item) => item.id === round.question_id);
    if (!question || !question.options.some((option) => option.id === input.selectedOptionId)) fail('INVALID');
    const submitted = await client.query(
      'SELECT 1 FROM answer_submissions WHERE round_id = $1 AND player_id = $2',
      [round.id, playerId]
    );
    if (submitted.rowCount) fail('DUPLICATE_SUBMISSION', 409);
    const submittedRoundNumber = match.round_number;
    const expired = isSubmissionExpired(round.deadline_at.getTime(), now);
    const correct = !expired && input.selectedOptionId === round.correct_option_id;
    const scoreDelta = expired ? 0 : answerScore(
      correct,
      round.issued_at.getTime(),
      round.deadline_at.getTime(),
      now
    );
    await client.query(
      `INSERT INTO answer_submissions (round_id,player_id,selected_option_id,score_delta,submitted_at)
       VALUES ($1,$2,$3,$4,to_timestamp($5 / 1000.0))`,
      [round.id, playerId, expired ? '__expired__' : input.selectedOptionId, scoreDelta, now]
    );
    if (scoreDelta) {
      await client.query(
        'UPDATE match_participants SET score = score + $3 WHERE match_id = $1 AND player_id = $2',
        [match.id, playerId, scoreDelta]
      );
    }
    const opponent = await client.query<{ player_id: string }>(
      'SELECT player_id FROM match_participants WHERE match_id = $1 AND player_id <> $2',
      [match.id, playerId]
    );
    for (const participant of opponent.rows) {
      await addInboxEvent(client, participant.player_id, 'opponent_turn_completed');
    }
    await advanceIfReady(client, match, now);
    const fresh = await client.query<MatchRow>(
      `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result
       FROM game_matches WHERE id = $1`,
      [match.id]
    );
    const updated = fresh.rows[0];
    const dto = await toMatchDTO(client, updated, playerId);
    await client.query('COMMIT');
    if (expired) fail('EXPIRED_SUBMISSION', 400);
    const playerScore = dto.playerScore;
    return {
      ok: true,
      code: 'ACCEPTED',
      isCorrect: correct,
      scoreDelta,
      revealedCorrectOptionId: round.correct_option_id,
      explanation: question.explanation,
      playerScore,
      opponentScore: dto.opponentScore,
      roundNumber: submittedRoundNumber,
      totalRounds: match.total_rounds,
      ...(updated.status === 'active' && updated.round_number > submittedRoundNumber ? { nextQuestion: dto.question } : {}),
      matchStatus: updated.status,
      ...(dto.result ? { result: dto.result } : {})
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function useMatchLifeline(
  pool: Pool,
  playerId: string,
  input: LifelineDTO & { matchId: string },
  idempotencyKey: string,
  now = Date.now()
): Promise<{ question?: ClientQuestionDTO; disabledOptionIds?: string[]; usedLifelines: LifelineType[]; match?: MatchDTO }> {
  assertKey(idempotencyKey);
  if (!LIFELINE_TYPES.has(input.type)) fail('INVALID');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previous = await client.query<{ result: unknown; match_id: string; action_type: string }>(
      'SELECT result,match_id,action_type FROM match_actions WHERE player_id = $1 AND idempotency_key = $2 FOR UPDATE',
      [playerId, idempotencyKey]
    );
    if (previous.rows[0]) {
      if (previous.rows[0].match_id !== input.matchId || previous.rows[0].action_type !== input.type) {
        fail('INVALID', 409);
      }
      await client.query('COMMIT');
      return previous.rows[0].result as Awaited<ReturnType<typeof useMatchLifeline>>;
    }
    const match = await lockedMatch(client, input.matchId, playerId);
    if (match.status !== 'active') fail('INVALID', 409);
    const current = await roundAndQuestion(client, match, playerId);
    if (!current.round || !current.question || current.answered || current.round.id !== input.roundId) fail('INVALID', 409);
    if (isSubmissionExpired(current.round.deadline_at.getTime(), now)) fail('EXPIRED_SUBMISSION', 400);
    if (current.round.used_lifelines.includes(input.type)) fail('INVALID', 409);
    const question = QUESTION_BANK.find((item) => item.id === current.round?.question_id);
    if (!question) throw new Error('Current question is missing from the question bank.');
    const usedLifelines = [...current.round.used_lifelines, input.type];
    let response: { question?: ClientQuestionDTO; disabledOptionIds?: string[]; usedLifelines: LifelineType[]; match?: MatchDTO };
    if (input.type === 'fifty') {
      const disabledOptionIds = question.options.filter((option) => option.id !== question.correctOptionId).slice(0, 2).map((option) => option.id);
      await client.query('UPDATE duel_rounds SET used_lifelines = $2::jsonb WHERE id = $1', [current.round.id, JSON.stringify(usedLifelines)]);
      response = { question: current.question, disabledOptionIds, usedLifelines };
    } else if (input.type === 'extra_time') {
      const deadlineAtMs = current.round.deadline_at.getTime() + 10_000;
      await client.query(
        'UPDATE duel_rounds SET deadline_at = to_timestamp($2 / 1000.0), used_lifelines = $3::jsonb WHERE id = $1',
        [current.round.id, deadlineAtMs, JSON.stringify(usedLifelines)]
      );
      response = {
        question: { ...current.question, deadlineAtMs, durationMs: current.question.durationMs + 10_000 },
        disabledOptionIds: current.disabledOptionIds,
        usedLifelines
      };
    } else {
      await client.query(
        `INSERT INTO answer_submissions (round_id,player_id,selected_option_id,score_delta,submitted_at)
         VALUES ($1,$2,'__skip__',0,to_timestamp($3 / 1000.0))`,
        [current.round.id, playerId, now]
      );
      await advanceIfReady(client, match, now);
      const fresh = await client.query<MatchRow>(
        `SELECT id,creator_id,mode,category_id,status,round_number,total_rounds,invite_code,result
         FROM game_matches WHERE id = $1`,
        [match.id]
      );
      const dto = await toMatchDTO(client, fresh.rows[0], playerId);
      response = { question: dto.question, usedLifelines, match: dto };
    }
    await client.query(
      'INSERT INTO match_actions (player_id,idempotency_key,match_id,action_type,result) VALUES ($1,$2,$3,$4,$5::jsonb)',
      [playerId, idempotencyKey, match.id, input.type, JSON.stringify(response)]
    );
    await client.query('COMMIT');
    return response;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function sendMatchReaction(
  pool: Pool,
  playerId: string,
  matchId: string,
  reaction: string,
  idempotencyKey: string
): Promise<{ accepted: true }> {
  assertKey(idempotencyKey);
  if (!REACTIONS.has(reaction)) fail('INVALID');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previous = await client.query<{ match_id: string; reaction: string }>(
      'SELECT match_id,reaction FROM match_reactions WHERE player_id = $1 AND idempotency_key = $2 FOR UPDATE',
      [playerId, idempotencyKey]
    );
    if (previous.rows[0]) {
      if (previous.rows[0].match_id !== matchId || previous.rows[0].reaction !== reaction) fail('INVALID', 409);
      await client.query('COMMIT');
      return { accepted: true };
    }
    const match = await lockedMatch(client, matchId, playerId);
    if (match.status !== 'active') fail('INVALID', 409);
    await client.query(
      `INSERT INTO match_reactions (player_id,idempotency_key,match_id,reaction)
       VALUES ($1,$2,$3,$4) ON CONFLICT (player_id,idempotency_key) DO NOTHING`,
      [playerId, idempotencyKey, match.id, reaction]
    );
    await client.query('COMMIT');
    return { accepted: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function isCompetitiveMode(mode: MatchMode): boolean {
  return mode !== 'practice';
}

export const matchRules = {
  dailyLimit: DAILY_FREE_MATCH_LIMIT,
  entryEnergy: MATCH_ENERGY_COST,
  graceMs: NETWORK_GRACE_MS
};
