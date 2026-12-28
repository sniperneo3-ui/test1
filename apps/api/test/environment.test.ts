import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('root .env.example documents database and SMTP configuration', () => {
  const example = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  const webExample = readFileSync(new URL('../../web/.env.local.example', import.meta.url), 'utf8');

  assert.match(example, /^DATABASE_URL=postgresql:\/\/[^\r\n]+$/m);
  assert.match(example, /^PG_POOL_MAX=5$/m);
  assert.match(example, /^OTP_HMAC_SECRET=replace-with-/m);
  assert.match(example, /^ENABLE_SMS_OTP=false$/m);
  assert.match(webExample, /^NEXT_PUBLIC_GAME_API_URL=http:\/\/localhost:8080$/m);
  for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM']) {
    assert.match(example, new RegExp(`^${key}=`, 'm'));
  }
});
