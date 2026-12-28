import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function createOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function digestOtp(secret: string, target: string, code: string): string {
  return createHmac('sha256', secret).update(`${target}:${code}`).digest('hex');
}

export function verifyOtpDigest(secret: string, target: string, code: string, expectedDigest: string): boolean {
  const actual = Buffer.from(digestOtp(secret, target, code), 'hex');
  const expected = Buffer.from(expectedDigest, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

export function verifyBearerToken(token: string, secret: string): string | undefined {
  const parts = token.split('.');
  if (parts.length !== 3) return undefined;
  const [encodedHeader, encodedPayload, signature] = parts;
  const expected = createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, 'base64url');
  } catch {
    return undefined;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return undefined;
  try {
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as { alg?: string };
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      aud?: string;
    };
    if (header.alg !== 'HS256' || typeof payload.sub !== 'string' || payload.aud !== 'trivia-duel') return undefined;
    if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) return undefined;
    return payload.sub;
  } catch {
    return undefined;
  }
}
