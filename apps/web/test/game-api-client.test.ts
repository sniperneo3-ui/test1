import assert from 'node:assert/strict';
import test from 'node:test';
import { GameApiError } from '@trivia-duel/shared';
import { MockGameApiClient, startLobbyPolling } from '../src/lib/game-api-client.ts';

test('mock practice completes with a fresh match and no ranked rewards', async () => {
  const client = new MockGameApiClient();
  const initial = await client.getLobby();
  let match = await client.createMatch({ mode: 'practice', categoryId: 'science' }, 'practice-start-key');
  const firstMatchId = match.id;
  const firstQuestionId = match.question?.questionId;
  const questionIds = new Set<string>();

  for (let round = 0; round < 5; round += 1) {
    const question = match.question;
    assert.ok(question);
    questionIds.add(question.questionId);
    const submission = {
      roundId: question.roundId,
      questionId: question.questionId,
      selectedOptionId: question.options[0].id
    };
    const answer = await client.submitMatchAnswer(match.id, submission);
    if (round === 0) {
      await assert.rejects(
        client.submitMatchAnswer(firstMatchId, submission),
        (error: unknown) => error instanceof GameApiError && error.code === 'DUPLICATE_SUBMISSION'
      );
    }
    if (answer.nextQuestion) {
      match = {
        ...match,
        roundNumber: answer.nextQuestion.roundNumber ?? match.roundNumber + 1,
        question: answer.nextQuestion
      };
    } else {
      assert.equal(answer.matchStatus, 'completed');
      assert.equal(answer.result?.rounds.length, 5);
      assert.equal(answer.result?.ranked, false);
      assert.equal(answer.result?.coinDelta, 0);
    }
  }

  assert.equal(questionIds.size, 5);
  const completed = await client.createMatch({ mode: 'practice', categoryId: 'science' }, 'practice-rematch-key');
  assert.notEqual(completed.id, firstMatchId);
  assert.notEqual(completed.question?.questionId, firstQuestionId);
  const after = await client.getLobby();
  assert.equal(after.snapshot.economy.coins, initial.snapshot.economy.coins);
  assert.equal(after.snapshot.economy.energy, initial.snapshot.economy.energy);
});

test('mock match IDs remain unique after restoring a persisted match', async () => {
  const originalClient = new MockGameApiClient();
  const previous = await originalClient.createMatch({ mode: 'practice', categoryId: 'science' }, 'before-reload-key');
  const restoredClient = new MockGameApiClient();
  restoredClient.restoreMatch(previous);

  const next = await restoredClient.createMatch({ mode: 'practice', categoryId: 'science' }, 'after-reload-key');
  assert.notEqual(next.id, previous.id);
});

test('mock lobby restoration retains persisted economy and inbox state', async () => {
  const client = new MockGameApiClient();
  const economy = {
    coins: 980, energy: 3, maxEnergy: 5, xp: 240, level: 2, matchesUsedToday: 2, dailyLimit: 5
  };
  const inbox = [{ id: 'alert-1', type: 'friend_invite' as const, createdAtMs: 1000, read: false }];
  client.restoreLobby({ economy, inbox });

  const snapshot = (await client.getLobby()).snapshot;
  assert.deepEqual(snapshot.economy, economy);
  assert.deepEqual(snapshot.inbox, inbox);
});

test('mock continue-match restoration preserves prior rounds in the final result', async () => {
  const originalClient = new MockGameApiClient();
  let match = await originalClient.createMatch({ mode: 'practice', categoryId: 'science' }, 'continue-before-reload');
  for (let round = 0; round < 2; round += 1) {
    const question = match.question!;
    await originalClient.submitMatchAnswer(match.id, {
      roundId: question.roundId,
      questionId: question.questionId,
      selectedOptionId: question.options[0].id
    });
    match = await originalClient.getMatch(match.id);
  }
  assert.equal(match.rounds?.length, 2);

  const restoredClient = new MockGameApiClient();
  restoredClient.restoreMatch(match);
  for (let round = 2; round < 5; round += 1) {
    const current = await restoredClient.getMatch(match.id);
    const question = current.question!;
    const result = await restoredClient.submitMatchAnswer(match.id, {
      roundId: question.roundId,
      questionId: question.questionId,
      selectedOptionId: question.options[0].id
    });
    if (round === 4) assert.equal(result.result?.rounds.length, 5);
  }
  const completed = await restoredClient.getMatch(match.id);
  assert.equal(completed.result?.rounds.length, 5);
  assert.deepEqual(completed.result?.rounds.map(({ roundNumber }) => roundNumber), [1, 2, 3, 4, 5]);
});

test('lobby polling sends the prior ETag and pauses requests while hidden', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const client = new MockGameApiClient();
  const originalGetLobby = client.getLobby.bind(client);
  const requestedEtags: (string | undefined)[] = [];
  client.getLobby = async (etag?: string) => {
    requestedEtags.push(etag);
    return originalGetLobby();
  };
  const documentRef = { hidden: false };
  const stop = startLobbyPolling(client, () => undefined, (error) => { throw error; }, documentRef);

  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(requestedEtags, [undefined]);
  documentRef.hidden = true;
  context.mock.timers.tick(15_000);
  assert.deepEqual(requestedEtags, [undefined]);
  documentRef.hidden = false;
  context.mock.timers.tick(15_000);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(requestedEtags, [undefined, '"mock-0-0"']);
  stop();
});

test('mock lifelines and reactions replay idempotently and reject key reuse', async () => {
  const client = new MockGameApiClient();
  const match = await client.createMatch({ mode: 'practice', categoryId: 'science' }, 'lifeline-match-key');
  const roundId = match.question!.roundId;
  const key = 'lifeline-action-key';
  const first = await client.useLifeline(match.id, { type: 'fifty', roundId }, key);
  const replay = await client.useLifeline(match.id, { type: 'fifty', roundId }, key);
  assert.deepEqual(replay.disabledOptionIds, first.disabledOptionIds);
  assert.equal(first.disabledOptionIds?.length, 2);
  await assert.rejects(
    client.useLifeline(match.id, { type: 'extra_time', roundId }, key),
    (error: unknown) => error instanceof GameApiError && error.code === 'INVALID'
  );
  assert.deepEqual(await client.sendReaction(match.id, '🔥', 'reaction-action-key'), { accepted: true });
  assert.deepEqual(await client.sendReaction(match.id, '🔥', 'reaction-action-key'), { accepted: true });
  await assert.rejects(
    client.sendReaction(match.id, '👏', 'reaction-action-key'),
    (error: unknown) => error instanceof GameApiError && error.code === 'INVALID'
  );
});

test('mock ranked category cost and energy charge apply once per idempotency key', async () => {
  const client = new MockGameApiClient();
  const starting = (await client.getLobby()).snapshot.economy;
  const created = await client.createMatch({ mode: 'ranked', categoryId: 'sports' }, 'ranked-match-key');
  const replay = await client.createMatch({ mode: 'ranked', categoryId: 'sports' }, 'ranked-match-key');
  const after = (await client.getLobby()).snapshot.economy;
  assert.equal(replay.id, created.id);
  assert.equal(after.coins, starting.coins - 20);
  assert.equal(after.energy, starting.energy - 1);
});

test('mock email OTP enforces resend cooldown and five-attempt lockout', async () => {
  const client = new MockGameApiClient();
  const challenge = await client.sendEmailOtp('player@example.com');
  await assert.rejects(
    client.sendEmailOtp('player@example.com'),
    (error: unknown) => error instanceof GameApiError && error.code === 'COOLDOWN_ACTIVE'
  );
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await assert.rejects(
      client.verifyOtp(challenge.challengeId, 'player@example.com', '000000'),
      (error: unknown) => error instanceof GameApiError
        && error.code === (attempt === 4 ? 'LOCKED' : 'INVALID')
    );
  }
  await assert.rejects(
    client.verifyOtp(challenge.challengeId, 'player@example.com', challenge.mockCode ?? ''),
    (error: unknown) => error instanceof GameApiError && error.code === 'LOCKED'
  );
});
