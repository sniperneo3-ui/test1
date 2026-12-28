import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS } from '@trivia-duel/shared';
import { createOtpCode, digestOtp, verifyOtpDigest } from './security.ts';

export class OtpIssueError extends Error {
  readonly code = 'COOLDOWN_ACTIVE' as const;
}

export type OtpVerifyResult =
  | { ok: true }
  | { ok: false; code: 'INCOMPLETE' | 'INVALID' | 'EXPIRED' | 'LOCKED' | 'NOT_FOUND' | 'COOLDOWN_ACTIVE' };

export async function issueOtp(
  pool: Pool,
  target: string,
  secret: string,
  nowMs = Date.now(),
  id: string = randomUUID()
): Promise<{ id: string; code: string; expiresAtMs: number; resendAvailableAtMs: number }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [target]);
    const previous = await client.query<{ resend_available_at: Date }>(
      'SELECT resend_available_at FROM otp_challenges WHERE target = $1 ORDER BY created_at DESC LIMIT 1',
      [target]
    );
    if (previous.rows[0] && previous.rows[0].resend_available_at.getTime() > nowMs) {
      throw new OtpIssueError('OTP resend cooldown is active.');
    }
    const code = createOtpCode();
    const expiresAtMs = nowMs + OTP_TTL_MS;
    const resendAvailableAtMs = nowMs + OTP_RESEND_COOLDOWN_MS;
    await client.query(
      `INSERT INTO otp_challenges (id, target, digest, created_at, expires_at, resend_available_at, attempts)
       VALUES ($1, $2, $3, to_timestamp($4 / 1000.0), to_timestamp($5 / 1000.0), to_timestamp($6 / 1000.0), 0)`,
      [id, target, digestOtp(secret, target, code), nowMs, expiresAtMs, resendAvailableAtMs]
    );
    await client.query('COMMIT');
    return { id, code, expiresAtMs, resendAvailableAtMs };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function verifyOtp(
  pool: Pool,
  id: string,
  target: string,
  code: string,
  secret: string,
  nowMs = Date.now()
): Promise<OtpVerifyResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, code: 'INCOMPLETE' };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{
      digest: string;
      expires_at: Date;
      attempts: number;
      locked_until: Date | null;
      verified_at: Date | null;
    }>(
      'SELECT digest, expires_at, attempts, locked_until, verified_at FROM otp_challenges WHERE id = $1 AND target = $2 FOR UPDATE',
      [id, target]
    );
    const challenge = result.rows[0];
    if (!challenge) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'NOT_FOUND' };
    }
    if (challenge.verified_at) {
      await client.query('COMMIT');
      return { ok: true };
    }
    if ((challenge.locked_until && challenge.locked_until.getTime() > nowMs) || challenge.attempts >= OTP_MAX_ATTEMPTS) {
      await client.query('COMMIT');
      return { ok: false, code: 'LOCKED' };
    }
    if (challenge.expires_at.getTime() < nowMs) {
      await client.query('COMMIT');
      return { ok: false, code: 'EXPIRED' };
    }
    if (!verifyOtpDigest(secret, target, code, challenge.digest)) {
      const attempts = challenge.attempts + 1;
      await client.query(
        `UPDATE otp_challenges SET attempts = $2,
         locked_until = CASE WHEN $2 >= $3 THEN to_timestamp($4 / 1000.0) ELSE NULL END WHERE id = $1`,
        [id, attempts, OTP_MAX_ATTEMPTS, nowMs + 15 * 60_000]
      );
      await client.query('COMMIT');
      return { ok: false, code: attempts >= OTP_MAX_ATTEMPTS ? 'LOCKED' : 'INVALID' };
    }
    await client.query('UPDATE otp_challenges SET verified_at = to_timestamp($2 / 1000.0) WHERE id = $1', [id, nowMs]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
