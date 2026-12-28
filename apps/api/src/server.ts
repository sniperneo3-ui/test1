import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  AVATAR_CATALOG,
  AvatarLoadoutSchema,
  AnswerSubmissionSchema,
  DEFAULT_LOADOUT,
  SmsOtpProviderStub
} from '@trivia-duel/shared';
import { z } from 'zod';
import { answerScore, DUEL_DURATION_MS, getTehranDayKey, isSubmissionExpired, MATCH_ENERGY_COST, QUESTION_BANK } from './duel.ts';
import { issueOtp, OtpIssueError, verifyOtp } from './otp-service.ts';
import { verifyBearerToken } from './security.ts';
import { SmtpEmailOtpProvider } from './email-otp-provider.ts';
import {
  createMatch,
  getMatch,
  joinMatch,
  MatchServiceError,
  sendMatchReaction,
  submitMatchAnswer,
  useMatchLifeline
} from './match-service.ts';

const port = Number(process.env.PORT ?? 8080);
const databaseUrl = process.env.DATABASE_URL;
const jwtSecret = process.env.JWT_SECRET;
const otpSecret = process.env.OTP_HMAC_SECRET;
const allowedOrigin = process.env.WEB_ORIGIN;
const enableSmsOtp = process.env.ENABLE_SMS_OTP === 'true';
const PG_POOL_MAX = 5;

if (!databaseUrl) throw new Error('DATABASE_URL must be configured');
if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
if (!otpSecret || otpSecret.length < 32) throw new Error('OTP_HMAC_SECRET must be at least 32 characters');
if (process.env.PG_POOL_MAX && Number(process.env.PG_POOL_MAX) !== PG_POOL_MAX) {
  throw new Error(`PG_POOL_MAX must remain ${PG_POOL_MAX}`);
}

const pool = new Pool({ connectionString: databaseUrl, max: PG_POOL_MAX });
const smsOtp = new SmsOtpProviderStub();
const emailOtp = new SmtpEmailOtpProvider();
const MAX_BODY_BYTES = 16_384;
const EmailTargetSchema = z.string().trim().toLowerCase().email().max(254);
const CreateMatchSchema = z.object({
  mode: z.enum(['ranked', 'practice', 'friend']),
  categoryId: z.string().min(1).max(64),
  opponentId: z.string().min(1).max(128).optional()
}).strict();
const MatchAnswerSchema = z.object({
  roundId: z.string().min(1),
  questionId: z.string().min(1),
  selectedOptionId: z.string().min(1)
}).strict();
const MatchLifelineSchema = z.object({
  type: z.enum(['fifty', 'extra_time', 'skip']),
  roundId: z.string().min(1)
}).strict();
const MatchReactionSchema = z.object({ reaction: z.string().min(1).max(16) }).strict();
const AccountLinkSchema = z.object({
  challengeId: z.string().min(1),
  target: z.string().min(1),
  code: z.string().min(1)
}).strict();
const IdempotencyKeySchema = z.string().min(8).max(128);

function sendJson(response: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += data.length;
    if (bytes > MAX_BODY_BYTES) throw Object.assign(new Error('Request body too large'), { status: 413 });
    chunks.push(data);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Malformed JSON body'), { status: 400 });
  }
}

function authenticatedPlayer(request: IncomingMessage): string | undefined {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) return undefined;
  return verifyBearerToken(authorization.slice(7), jwtSecret!);
}

function playerOrReject(request: IncomingMessage, response: ServerResponse): string | undefined {
  const playerId = authenticatedPlayer(request);
  if (!playerId) sendJson(response, 401, { ok: false, code: 'UNAUTHORIZED', message: 'A valid access token is required.' });
  return playerId;
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const origin = request.headers.origin;
  if (allowedOrigin && origin === allowedOrigin) {
    response.setHeader('access-control-allow-origin', allowedOrigin);
    response.setHeader('vary', 'Origin');
    response.setHeader('access-control-allow-headers', 'authorization,content-type,x-idempotency-key,if-none-match');
    response.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);

  if (request.method === 'GET' && url.pathname === '/healthz') {
    let db: 'ok' | 'error' = 'ok';
    try {
      await pool.query('SELECT 1');
    } catch (error) {
      db = 'error';
      console.error('Health check database query failed:', error);
    }
    sendJson(response, db === 'ok' ? 200 : 503, { ok: db === 'ok', db, serverTimeUtc: new Date().toISOString() });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/otp/sms') {
    const result = enableSmsOtp
      ? await smsOtp.sendCode('', '', Date.now())
      : { ok: false, code: 'SMS_PROVIDER_NOT_CONFIGURED' as const };
    sendJson(response, 503, { ok: false, code: result.code, message: 'SMS delivery is not configured.' });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/otp/email/send') {
    const body = await readJson(request) as { target?: unknown };
    const parsedTarget = EmailTargetSchema.safeParse(body && typeof body === 'object' ? body.target : undefined);
    if (!parsedTarget.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid email address is required.' });
      return;
    }
    const now = Date.now();
    let challenge: Awaited<ReturnType<typeof issueOtp>>;
    try {
      challenge = await issueOtp(pool, parsedTarget.data, otpSecret!, now);
    } catch (error) {
      if (error instanceof OtpIssueError) {
        sendJson(response, 429, { ok: false, code: error.code, message: error.message });
        return;
      }
      throw error;
    }
    try {
      const delivery = await emailOtp.sendCode(parsedTarget.data, challenge.code, now);
      if (!delivery.ok) {
        await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challenge.id]);
        sendJson(response, 503, { ok: false, code: delivery.code, message: 'Email delivery is not configured.' });
        return;
      }
      sendJson(response, 200, {
        ok: true,
        challengeId: challenge.id,
        expiresAtMs: challenge.expiresAtMs,
        resendAvailableAtMs: challenge.resendAvailableAtMs
      });
    } catch (error) {
      await pool.query('DELETE FROM otp_challenges WHERE id = $1', [challenge.id]);
      throw error;
    }
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/otp/verify') {
    const body = await readJson(request) as { challengeId?: unknown; target?: unknown; code?: unknown };
    if (typeof body.challengeId !== 'string' || typeof body.target !== 'string' || typeof body.code !== 'string') {
      sendJson(response, 400, { ok: false, code: 'INCOMPLETE', message: 'Challenge, target, and code are required.' });
      return;
    }
    const result = await verifyOtp(pool, body.challengeId, body.target, body.code, otpSecret!);
    sendJson(response, result.ok ? 200 : result.code === 'NOT_FOUND' ? 404 : 400, result.ok
      ? { ok: true }
      : { ok: false, code: result.code, message: 'OTP verification failed.' });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/account/email/link') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const body = AccountLinkSchema.safeParse(await readJson(request));
    if (!body.success) {
      sendJson(response, 400, { ok: false, code: 'INCOMPLETE', message: 'Challenge, target, and code are required.' });
      return;
    }
    const target = EmailTargetSchema.safeParse(body.data.target);
    if (!target.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid email address is required.' });
      return;
    }
    const verified = await verifyOtp(pool, body.data.challengeId, target.data, body.data.code, otpSecret!);
    if (!verified.ok) {
      sendJson(response, verified.code === 'NOT_FOUND' ? 404 : 400, {
        ok: false,
        code: verified.code,
        message: 'OTP verification failed.'
      });
      return;
    }
    try {
      const linked = await pool.query(
        'UPDATE players SET email = $2, email_verified_at = now() WHERE id = $1 RETURNING id',
        [playerId, target.data]
      );
      if (!linked.rowCount) {
        sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Player was not found.' });
        return;
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        sendJson(response, 409, { ok: false, code: 'ACCOUNT_CONFLICT', message: 'This email is already linked to another account.' });
        return;
      }
      throw error;
    }
    sendJson(response, 200, { ok: true, email: target.data });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/matches') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const key = IdempotencyKeySchema.safeParse(request.headers['x-idempotency-key']);
    const input = CreateMatchSchema.safeParse(await readJson(request));
    if (!key.success || !input.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'Match mode, category, and idempotency key are required.' });
      return;
    }
    sendJson(response, 201, await createMatch(pool, playerId, input.data, key.data));
    return;
  }

  const matchRoute = url.pathname.match(/^\/api\/matches\/([^/]+)(?:\/(join|answer|lifelines|reactions))?$/);
  if (matchRoute) {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const matchId = decodeURIComponent(matchRoute[1]);
    const action = matchRoute[2];
    if (request.method === 'GET' && !action) {
      sendJson(response, 200, await getMatch(pool, matchId, playerId));
      return;
    }
    if (request.method === 'POST' && action === 'join') {
      const key = IdempotencyKeySchema.safeParse(request.headers['x-idempotency-key']);
      if (!key.success) {
        sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid X-Idempotency-Key is required.' });
        return;
      }
      sendJson(response, 200, await joinMatch(pool, playerId, matchId, key.data));
      return;
    }
    if (request.method === 'POST' && action === 'answer') {
      const input = MatchAnswerSchema.safeParse(await readJson(request));
      if (!input.success) {
        sendJson(response, 400, { ok: false, code: 'INCOMPLETE', message: 'Round, question, and selected answer are required.' });
        return;
      }
      sendJson(response, 200, await submitMatchAnswer(pool, playerId, { matchId, ...input.data }));
      return;
    }
    if (request.method === 'POST' && action === 'lifelines') {
      const key = IdempotencyKeySchema.safeParse(request.headers['x-idempotency-key']);
      const input = MatchLifelineSchema.safeParse(await readJson(request));
      if (!key.success || !input.success) {
        sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid lifeline request is required.' });
        return;
      }
      sendJson(response, 200, await useMatchLifeline(pool, playerId, { matchId, ...input.data }, key.data));
      return;
    }
    if (request.method === 'POST' && action === 'reactions') {
      const key = IdempotencyKeySchema.safeParse(request.headers['x-idempotency-key']);
      const input = MatchReactionSchema.safeParse(await readJson(request));
      if (!key.success || !input.success) {
        sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid reaction request is required.' });
        return;
      }
      sendJson(response, 200, await sendMatchReaction(pool, playerId, matchId, input.data.reaction, key.data));
      return;
    }
  }

  if (request.method === 'GET' && url.pathname === '/api/lobby') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const player = await pool.query<{
      coins: number; energy: number; max_energy: number; xp: number; level: number;
      matches_used_today: number; daily_limit: number;
    }>(
      'SELECT coins,energy,max_energy,xp,level,matches_used_today,daily_limit FROM players WHERE id = $1',
      [playerId]
    );
    if (!player.rows[0]) {
      sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Player was not found.' });
      return;
    }
    const inbox = await pool.query<{ id: string; type: string; created_at: Date; read: boolean }>(
      'SELECT id,type,created_at,read FROM inbox WHERE player_id = $1 ORDER BY created_at DESC LIMIT 50',
      [playerId]
    );
    const turns = await pool.query<{
      id: string; mode: 'ranked' | 'practice' | 'friend'; status: 'waiting' | 'active';
      category_id: string; round_number: number; opponent_id: string | null;
      has_answered: boolean;
    }>(
      `SELECT m.id,m.mode,m.status,m.category_id,m.round_number,opponent.player_id AS opponent_id,
       EXISTS (
         SELECT 1 FROM duel_rounds d JOIN answer_submissions a ON a.round_id = d.id
         WHERE d.match_id = m.id AND d.round_number = m.round_number AND a.player_id = $1
       ) AS has_answered
       FROM game_matches m JOIN match_participants own ON own.match_id = m.id AND own.player_id = $1
       LEFT JOIN match_participants opponent ON opponent.match_id = m.id AND opponent.player_id <> $1
       WHERE m.status IN ('waiting','active') ORDER BY m.updated_at DESC LIMIT 20`,
      [playerId]
    );
    const state = player.rows[0];
    const body = {
      economy: {
        coins: state.coins,
        energy: state.energy,
        maxEnergy: state.max_energy,
        xp: state.xp,
        level: state.level,
        matchesUsedToday: state.matches_used_today,
        dailyLimit: state.daily_limit
      },
      activeTurns: turns.rows.map((turn) => ({
        id: turn.id,
        mode: turn.mode,
        status: turn.status,
        categoryId: turn.category_id,
        roundNumber: turn.round_number,
        opponentName: turn.opponent_id ? 'Opponent' : '',
        needsPlayerAction: turn.status === 'active' && !turn.has_answered
      })),
      inbox: inbox.rows.map((item) => ({
        id: item.id, type: item.type, createdAtMs: item.created_at.getTime(), read: item.read
      }))
    };
    const etag = `"${createHash('sha256').update(JSON.stringify(body)).digest('hex')}"`;
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304, { etag, 'cache-control': 'private, no-cache' });
      response.end();
      return;
    }
    sendJson(response, 200, body, { etag, 'cache-control': 'private, no-cache' });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/profile') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const result = await pool.query<{ wins: number; losses: number; xp: number; level: number }>(
      'SELECT wins,losses,xp,level FROM players WHERE id = $1',
      [playerId]
    );
    const profile = result.rows[0];
    if (!profile) {
      sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Player was not found.' });
      return;
    }
    const total = profile.wins + profile.losses;
    const accuracy = await pool.query<{ category_id: string; correct: number; total: number }>(
      `SELECT d.category_id,
       count(*) FILTER (WHERE a.selected_option_id = d.correct_option_id)::int AS correct,
       count(*)::int AS total
       FROM answer_submissions a
       JOIN duel_rounds d ON d.id = a.round_id
       WHERE a.player_id = $1
         AND d.match_id IS NOT NULL
         AND a.selected_option_id NOT IN ('__expired__','__skip__')
       GROUP BY d.category_id`,
      [playerId]
    );
    const accuracyByCategory = Object.fromEntries(
      accuracy.rows.map((row) => [row.category_id, row.total ? Math.round((row.correct / row.total) * 100) : 0])
    );
    sendJson(response, 200, {
      playerId,
      ...profile,
      winRate: total ? Math.round((profile.wins / total) * 100) : 0,
      categoryAccuracy: Object.fromEntries(
        [...new Set(QUESTION_BANK.map((question) => question.categoryId))]
          .map((category) => [category, accuracyByCategory[category] ?? 0])
      )
    });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/avatar/catalog') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const owned = await pool.query<{ item_id: string }>(
      'SELECT item_id FROM avatar_items WHERE player_id = $1',
      [playerId]
    );
    const equipped = await pool.query<{ loadout: unknown }>(
      'SELECT loadout FROM player_avatars WHERE player_id = $1',
      [playerId]
    );
    const ownedIds = new Set(owned.rows.map((row) => row.item_id));
    sendJson(response, 200, {
      items: AVATAR_CATALOG.map((item) => ({ ...item, owned: ownedIds.has(item.id) })),
      equipped: equipped.rows[0]?.loadout ?? DEFAULT_LOADOUT
    });
    return;
  }

  const avatarPurchase = url.pathname.match(/^\/api\/avatar\/([^/]+)\/purchase$/);
  if (request.method === 'POST' && avatarPurchase) {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const key = IdempotencyKeySchema.safeParse(request.headers['x-idempotency-key']);
    if (!key.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid X-Idempotency-Key is required.' });
      return;
    }
    const itemId = decodeURIComponent(avatarPurchase[1]);
    const item = AVATAR_CATALOG.find((candidate) => candidate.id === itemId);
    if (!item) {
      sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Avatar item was not found.' });
      return;
    }
    if (item.owned || typeof item.cost !== 'number') {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'This avatar item is not available for purchase.' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const prior = await client.query<{ result: { itemId: string; coins: number } }>(
        'SELECT result FROM economy_ledger WHERE player_id = $1 AND idempotency_key = $2 FOR UPDATE',
        [playerId, key.data]
      );
      if (prior.rows[0]?.result) {
        await client.query('COMMIT');
        sendJson(response, 200, prior.rows[0].result);
        return;
      }
      const player = await client.query<{ coins: number }>(
        'SELECT coins FROM players WHERE id = $1 FOR UPDATE',
        [playerId]
      );
      if (!player.rows[0]) {
        await client.query('ROLLBACK');
        sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Player was not found.' });
        return;
      }
      const owned = await client.query('SELECT 1 FROM avatar_items WHERE player_id = $1 AND item_id = $2 FOR UPDATE', [playerId, itemId]);
      if (owned.rowCount) {
        await client.query('ROLLBACK');
        sendJson(response, 409, { ok: false, code: 'INVALID', message: 'Avatar item is already owned.' });
        return;
      }
      if (player.rows[0].coins < item.cost) {
        await client.query('ROLLBACK');
        sendJson(response, 403, { ok: false, code: 'INSUFFICIENT_COINS', message: 'Insufficient coins.' });
        return;
      }
      await client.query(
        `INSERT INTO economy_ledger (player_id,idempotency_key,entry_type,coin_delta)
         VALUES ($1,$2,'avatar_purchase',$3)`,
        [playerId, key.data, -item.cost]
      );
      await client.query('UPDATE players SET coins = coins - $2 WHERE id = $1', [playerId, item.cost]);
      await client.query(
        'INSERT INTO avatar_items (player_id,item_id,layer) VALUES ($1,$2,$3)',
        [playerId, itemId, item.layer]
      );
      const result = { itemId, coins: player.rows[0].coins - item.cost };
      await client.query(
        'UPDATE economy_ledger SET result = $3::jsonb WHERE player_id = $1 AND idempotency_key = $2',
        [playerId, key.data, JSON.stringify(result)]
      );
      await client.query('COMMIT');
      sendJson(response, 200, result);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/avatar') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const parsed = AvatarLoadoutSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'Avatar loadout is invalid.' });
      return;
    }
    const knownItems = new Set(AVATAR_CATALOG.map((item) => item.id));
    for (const [layer, itemId] of Object.entries(parsed.data)) {
      if (!knownItems.has(itemId)) {
        sendJson(response, 400, { ok: false, code: 'INVALID', message: `Unknown ${layer} item.` });
        return;
      }
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const [layer, itemId] of Object.entries(parsed.data)) {
        const owned = await client.query(
          'SELECT 1 FROM avatar_items WHERE player_id = $1 AND item_id = $2 AND layer = $3 FOR KEY SHARE',
          [playerId, itemId, layer]
        );
        if (owned.rowCount !== 1) {
          await client.query('ROLLBACK');
          sendJson(response, 403, { ok: false, code: 'ITEM_LOCKED', message: 'Avatar item is not owned.' });
          return;
        }
      }
      await client.query(
        `INSERT INTO player_avatars (player_id, loadout) VALUES ($1, $2::jsonb)
         ON CONFLICT (player_id) DO UPDATE SET loadout = EXCLUDED.loadout`,
        [playerId, JSON.stringify(parsed.data)]
      );
      await client.query('COMMIT');
      sendJson(response, 200, { ok: true, loadout: parsed.data });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/duels/start') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const idempotencyKey = request.headers['x-idempotency-key'];
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'A valid X-Idempotency-Key is required.' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<{ result: unknown }>(
        'SELECT result FROM economy_ledger WHERE player_id = $1 AND idempotency_key = $2 FOR UPDATE',
        [playerId, idempotencyKey]
      );
      if (existing.rows[0]?.result) {
        await client.query('COMMIT');
        sendJson(response, 200, existing.rows[0].result);
        return;
      }
      const now = Date.now();
      const dayKey = getTehranDayKey(now);
      const player = await client.query<{
        energy: number; max_energy: number; coins: number; matches_used_today: number;
        daily_limit: number; last_reset_key: string;
      }>('SELECT energy,max_energy,coins,matches_used_today,daily_limit,last_reset_key::text FROM players WHERE id = $1 FOR UPDATE', [playerId]);
      if (!player.rows[0]) {
        await client.query('ROLLBACK');
        sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Player was not found.' });
        return;
      }
      let state = player.rows[0];
      if (state.last_reset_key !== dayKey) {
        const reset = await client.query(
          'UPDATE players SET energy = max_energy, matches_used_today = 0, last_reset_key = $2 WHERE id = $1 RETURNING energy,max_energy,coins,matches_used_today,daily_limit,last_reset_key::text',
          [playerId, dayKey]
        );
        state = reset.rows[0];
      }
      if (state.matches_used_today >= state.daily_limit) {
        await client.query('ROLLBACK');
        sendJson(response, 403, { ok: false, code: 'DAILY_LIMIT_REACHED', message: 'Daily match limit reached.' });
        return;
      }
      if (state.energy < MATCH_ENERGY_COST) {
        await client.query('ROLLBACK');
        sendJson(response, 403, { ok: false, code: 'INSUFFICIENT_ENERGY', message: 'Insufficient energy.' });
        return;
      }
      const ledger = await client.query(
        `INSERT INTO economy_ledger (player_id,idempotency_key,entry_type,energy_delta)
         VALUES ($1,$2,'duel_start',$3) ON CONFLICT (player_id,idempotency_key) DO NOTHING RETURNING id`,
        [playerId, idempotencyKey, -MATCH_ENERGY_COST]
      );
      if (ledger.rowCount !== 1) {
        const replay = await client.query<{ result: unknown }>(
          'SELECT result FROM economy_ledger WHERE player_id = $1 AND idempotency_key = $2',
          [playerId, idempotencyKey]
        );
        await client.query('COMMIT');
        if (replay.rows[0]?.result) sendJson(response, 200, replay.rows[0].result);
        else sendJson(response, 409, { ok: false, code: 'INVALID', message: 'Idempotent operation is still being finalized.' });
        return;
      }
      const q = QUESTION_BANK[0];
      const roundId = randomUUID();
      const issuedAt = new Date(now);
      const deadlineAt = new Date(now + DUEL_DURATION_MS);
      const payload = {
        ok: true,
        question: {
          roundId, questionId: q.id, text: q.text, options: q.options,
          deadlineAtMs: deadlineAt.getTime(), durationMs: DUEL_DURATION_MS
        }
      };
      await client.query(
        `UPDATE players SET energy = energy - $2, matches_used_today = matches_used_today + 1 WHERE id = $1`,
        [playerId, MATCH_ENERGY_COST]
      );
      await client.query(
        `INSERT INTO duel_rounds (id,player_id,question_id,correct_option_id,issued_at,deadline_at,answer_explanation)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [roundId, playerId, q.id, q.correctOptionId, issuedAt, deadlineAt, JSON.stringify(q.explanation)]
      );
      await client.query(
        'UPDATE economy_ledger SET result = $3::jsonb WHERE player_id = $1 AND idempotency_key = $2',
        [playerId, idempotencyKey, JSON.stringify(payload)]
      );
      await client.query('COMMIT');
      sendJson(response, 200, payload);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/duels/answer') {
    const playerId = playerOrReject(request, response);
    if (!playerId) return;
    const parsed = AnswerSubmissionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      sendJson(response, 400, { ok: false, code: 'INVALID', message: 'Answer submission is invalid.' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query<{
        question_id: string; correct_option_id: string; issued_at: Date;
        deadline_at: Date; answer_explanation: Record<string, string>;
      }>(
        'SELECT question_id,correct_option_id,issued_at,deadline_at,answer_explanation FROM duel_rounds WHERE id = $1 AND player_id = $2 FOR UPDATE',
        [parsed.data.roundId, playerId]
      );
      const round = result.rows[0];
      if (!round) {
        await client.query('ROLLBACK');
        sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Duel round was not found.' });
        return;
      }
      if (parsed.data.questionId !== round.question_id) {
        await client.query('ROLLBACK');
        sendJson(response, 400, { ok: false, code: 'INVALID', message: 'Question does not belong to this round.' });
        return;
      }
      const submittedAt = Date.now();
      const expired = isSubmissionExpired(round.deadline_at.getTime(), submittedAt);
      const scoreDelta = expired ? 0 : answerScore(
        parsed.data.selectedOptionId === round.correct_option_id,
        round.issued_at.getTime(),
        round.deadline_at.getTime(),
        submittedAt
      );
      const inserted = await client.query(
        `INSERT INTO answer_submissions (round_id,player_id,selected_option_id,score_delta)
         VALUES ($1,$2,$3,$4) ON CONFLICT (round_id,player_id) DO NOTHING RETURNING score_delta`,
        [parsed.data.roundId, playerId, parsed.data.selectedOptionId, scoreDelta]
      );
      if (inserted.rowCount !== 1) {
        await client.query('COMMIT');
        sendJson(response, 409, { ok: false, code: 'DUPLICATE_SUBMISSION', scoreDelta: 0 });
        return;
      }
      await client.query('COMMIT');
      sendJson(response, expired ? 400 : 200, expired
        ? { ok: false, code: 'EXPIRED_SUBMISSION', scoreDelta: 0 }
        : {
          ok: true,
          code: 'ACCEPTED',
          isCorrect: scoreDelta > 0,
          scoreDelta,
          revealedCorrectOptionId: round.correct_option_id,
          explanation: round.answer_explanation
        });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  sendJson(response, 404, { ok: false, code: 'NOT_FOUND', message: 'Route not found.' });
}

const server = createServer((request, response) => {
  void handle(request, response).catch((error: unknown) => {
    if (error instanceof MatchServiceError) {
      sendJson(response, error.status, { ok: false, code: error.code, message: error.message });
      return;
    }
    if (error instanceof Error && 'status' in error && (error.status === 400 || error.status === 413)) {
      sendJson(response, error.status, { ok: false, code: 'INVALID', message: error.message });
      return;
    }
    console.error('API request failed:', error);
    if (!response.headersSent) sendJson(response, 500, { ok: false, code: 'INTERNAL', message: 'Internal server error.' });
    else response.destroy(error instanceof Error ? error : undefined);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Trivia Duel API listening on ${port}`);
});

function shutdown(): void {
  server.close(() => {
    void pool.end().then(() => process.exit(0), (error: unknown) => {
      console.error('Failed to close PostgreSQL pool:', error);
      process.exit(1);
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
