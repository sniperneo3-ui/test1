import assert from 'node:assert/strict';
import test from 'node:test';
import { OTP_MAX_ATTEMPTS } from '@trivia-duel/shared';
import { answerScore, isSubmissionExpired, NETWORK_GRACE_MS, questionForCategory } from '../src/duel.ts';
import { createOtpCode, digestOtp, verifyBearerToken, verifyOtpDigest } from '../src/security.ts';
import { applyLedgerChange } from '../src/ledger.ts';
import { SmtpEmailOtpProvider } from '../src/email-otp-provider.ts';
import type { PoolClient } from 'pg';
import type { Pool } from 'pg';
import { issueOtp, OtpIssueError, verifyOtp } from '../src/otp-service.ts';
import { createHmac } from 'node:crypto';

class FakeOtpPool {
  state?: {
    id: string;
    target: string;
    digest: string;
    expiresAt: Date;
    resendAvailableAt: Date;
    attempts: number;
    lockedUntil: Date | null;
    verifiedAt: Date | null;
  };

  async connect() {
    return {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql.startsWith('SELECT resend_available_at')) {
          const state = this.state;
          return { rows: state && state.target === values[0] ? [{ resend_available_at: state.resendAvailableAt }] : [], rowCount: 1 };
        }
        if (sql.startsWith('INSERT INTO otp_challenges')) {
          this.state = {
            id: String(values[0]),
            target: String(values[1]),
            digest: String(values[2]),
            expiresAt: new Date(Number(values[4])),
            resendAvailableAt: new Date(Number(values[5])),
            attempts: 0,
            lockedUntil: null,
            verifiedAt: null
          };
          return { rows: [], rowCount: 1 };
        }
        if (sql.startsWith('SELECT digest, expires_at')) {
          const state = this.state;
          return {
            rows: state && state.id === values[0] && state.target === values[1] ? [{
              digest: state.digest,
              expires_at: state.expiresAt,
              attempts: state.attempts,
              locked_until: state.lockedUntil,
              verified_at: state.verifiedAt
            }] : [],
            rowCount: 1
          };
        }
        if (sql.startsWith('UPDATE otp_challenges SET attempts')) {
          if (this.state) {
            this.state.attempts = Number(values[1]);
            this.state.lockedUntil = this.state.attempts >= Number(values[2]) ? new Date(Number(values[3])) : null;
          }
          return { rows: [], rowCount: 1 };
        }
        if (sql.startsWith('UPDATE otp_challenges SET verified_at')) {
          if (this.state) this.state.verifiedAt = new Date(Number(values[1]));
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      },
      release: () => undefined
    };
  }
}

test('OTP HMAC digest validates only the intended target and code', () => {
  const digest = digestOtp('test-secret-with-more-than-32-characters', 'player@example.test', '482915');
  assert.equal(verifyOtpDigest('test-secret-with-more-than-32-characters', 'player@example.test', '482915', digest), true);
  assert.equal(verifyOtpDigest('test-secret-with-more-than-32-characters', 'player@example.test', '482916', digest), false);
  assert.equal(verifyOtpDigest('test-secret-with-more-than-32-characters', 'other@example.test', '482915', digest), false);
});

test('OTP generation returns a zero-padded six digit code', () => {
  for (let index = 0; index < 100; index++) assert.match(createOtpCode(), /^\d{6}$/);
  assert.equal(OTP_MAX_ATTEMPTS, 5);
});

test('database OTP service locks on five failures, preserves incomplete attempts, and enforces resend cooldown', async () => {
  const pool = new FakeOtpPool();
  const now = 1_700_000_000_000;
  const secret = 'test-secret-with-more-than-32-characters';
  const issued = await issueOtp(pool as unknown as Pool, 'player@example.test', secret, now, 'challenge-1');
  assert.match(issued.code, /^\d{6}$/);
  assert.notEqual(pool.state?.digest, issued.code);

  const incomplete = await verifyOtp(pool as unknown as Pool, issued.id, 'player@example.test', '123', secret, now);
  assert.deepEqual(incomplete, { ok: false, code: 'INCOMPLETE' });
  assert.equal(pool.state?.attempts, 0);

  const incorrectCode = issued.code === '000000' ? '000001' : '000000';
  for (let attempt = 1; attempt <= OTP_MAX_ATTEMPTS; attempt++) {
    const result = await verifyOtp(pool as unknown as Pool, issued.id, 'player@example.test', incorrectCode, secret, now + attempt);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, attempt === OTP_MAX_ATTEMPTS ? 'LOCKED' : 'INVALID');
  }
  const locked = await verifyOtp(pool as unknown as Pool, issued.id, 'player@example.test', issued.code, secret, now + 10);
  assert.deepEqual(locked, { ok: false, code: 'LOCKED' });

  await assert.rejects(
    issueOtp(pool as unknown as Pool, 'player@example.test', secret, now + 15_000, 'challenge-2'),
    (error: unknown) => error instanceof OtpIssueError && error.code === 'COOLDOWN_ACTIVE'
  );
});

test('database OTP service rejects expired challenges without consuming attempts', async () => {
  const pool = new FakeOtpPool();
  const now = 1_700_000_000_000;
  const secret = 'test-secret-with-more-than-32-characters';
  const issued = await issueOtp(pool as unknown as Pool, 'player@example.test', secret, now, 'challenge-expired');
  pool.state!.expiresAt = new Date(now - 1);
  const result = await verifyOtp(pool as unknown as Pool, issued.id, 'player@example.test', issued.code, secret, now);
  assert.deepEqual(result, { ok: false, code: 'EXPIRED' });
  assert.equal(pool.state?.attempts, 0);
});

test('email OTP provider fails explicitly when SMTP is not configured', async () => {
  const result = await new SmtpEmailOtpProvider({}).sendCode('player@example.test', '123456', Date.now());
  assert.deepEqual(result, { ok: false, code: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
});

test('duel submission grace is inclusive and server-authoritative', () => {
  const deadlineAt = 50_000;
  assert.equal(isSubmissionExpired(deadlineAt, deadlineAt + NETWORK_GRACE_MS), false);
  assert.equal(isSubmissionExpired(deadlineAt, deadlineAt + NETWORK_GRACE_MS + 1), true);
  assert.equal(answerScore(true, 0, 10_000, 0), 150);
  assert.equal(answerScore(false, 0, 10_000, 0), 0);
});

test('each five-round match receives distinct category questions', () => {
  const questions = Array.from({ length: 5 }, (_, index) =>
    questionForCategory('science', index + 1, 'match-seed-a').id
  );
  const rematch = questionForCategory('science', 1, 'match-seed-b').id;
  assert.equal(new Set(questions).size, 5);
  assert.notEqual(rematch, questions[0]);
});

test('idempotent energy and coin ledger only applies a key once', async () => {
  let ledgerInsertions = 0;
  let balanceUpdates = 0;
  const client = {
    query: async (sql: string) => {
      if (sql.includes('INSERT INTO economy_ledger')) {
        ledgerInsertions++;
        return { rowCount: ledgerInsertions === 1 ? 1 : 0 };
      }
      balanceUpdates++;
      return { rowCount: 1 };
    }
  };
  const change = {
    playerId: 'player-1',
    idempotencyKey: 'answer-round-1',
    entryType: 'reward' as const,
    energyDelta: 0,
    coinDelta: 25
  };
  assert.equal(await applyLedgerChange(client as unknown as PoolClient, change), true);
  assert.equal(await applyLedgerChange(client as unknown as PoolClient, change), false);
  assert.equal(balanceUpdates, 1);
});

test('bearer token validation checks signature, audience, and expiration', () => {
  const secret = 'test-secret-with-more-than-32-characters';
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const sign = (payload: object) => {
    const head = encode({ alg: 'HS256', typ: 'JWT' });
    const body = encode(payload);
    const signature = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
    return `${head}.${body}.${signature}`;
  };
  assert.equal(verifyBearerToken(sign({
    sub: 'player-1', aud: 'trivia-duel', exp: Math.floor(Date.now() / 1000) + 60
  }), secret), 'player-1');
  assert.equal(verifyBearerToken(sign({
    sub: 'player-1', aud: 'other', exp: Math.floor(Date.now() / 1000) + 60
  }), secret), undefined);
  assert.equal(verifyBearerToken('not.a.token', secret), undefined);
});
