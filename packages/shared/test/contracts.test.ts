import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  AvatarLoadoutSchema,
  AnswerSubmissionSchema,
  ClientQuestionSchema,
  STITCH_SLOTS,
  getLocaleDir,
  randomizeOwnedAvatar,
  validateOwnedLoadout,
  DEFAULT_LOADOUT,
  AVATAR_CATALOG,
  SmsOtpProviderStub,
  dispatchAlertEvent
} from '../src/index.ts';

const faPath = new URL('../../../apps/web/locales/fa.json', import.meta.url);
const enPath = new URL('../../../apps/web/locales/en.json', import.meta.url);

function flatten(value: unknown, prefix = '', output: Record<string, string> = {}): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return output;
  for (const [key, child] of Object.entries(value)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') output[fullKey] = child;
    else flatten(child, fullKey, output);
  }
  return output;
}

test('locales have parity, matching interpolation tokens, and Persian contains no Latin words', async () => {
  const fa = flatten(JSON.parse(await readFile(faPath, 'utf8')));
  const en = flatten(JSON.parse(await readFile(enPath, 'utf8')));
  assert.deepEqual(Object.keys(fa).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) {
    assert.deepEqual((fa[key].match(/\{[A-Za-z0-9_]+\}/g) ?? []).sort(), (en[key].match(/\{[A-Za-z0-9_]+\}/g) ?? []).sort(), key);
    assert.doesNotMatch(fa[key].replace(/\{[A-Za-z0-9_]+\}/g, ''), /[A-Za-z]{2,}/, key);
  }
});

test('Stitch lobby slots and locale direction map are stable contracts', () => {
  assert.deepEqual(STITCH_SLOTS, [
    'lobby-shell', 'lobby-topbar', 'lobby-currencies', 'lobby-hero-cta', 'lobby-active-turns', 'lobby-bottom-nav'
  ]);
  assert.equal(getLocaleDir('fa'), 'rtl');
  assert.equal(getLocaleDir('en'), 'ltr');
});

test('SMS OTP provider stub reports its configured-offline state', async () => {
  const result = await new SmsOtpProviderStub().sendCode('+10000000000', '123456', Date.now());
  assert.deepEqual(result, { ok: false, code: 'SMS_PROVIDER_NOT_CONFIGURED' });
});

test('avatar schema accepts six layers and randomization selects owned catalog items', () => {
  assert.equal(AvatarLoadoutSchema.safeParse(DEFAULT_LOADOUT).success, true);
  for (let index = 0; index < 50; index++) {
    const loadout = randomizeOwnedAvatar();
    assert.equal(validateOwnedLoadout(loadout).ok, true);
  }
  assert.ok(AVATAR_CATALOG.some((item) => !item.owned));
  assert.deepEqual(validateOwnedLoadout({ ...DEFAULT_LOADOUT, hat: 'hat_crown' }), {
    ok: false, code: 'ITEM_LOCKED', itemId: 'hat_crown'
  });
});

test('client question contract rejects server-only answer fields', () => {
  const safe = {
    roundId: 'round-1',
    questionId: 'q-1',
    text: { en: 'Question?' },
    options: [{ id: 'a', label: { en: 'One' } }],
    deadlineAtMs: 1000,
    durationMs: 15000
  };
  assert.equal(ClientQuestionSchema.safeParse(safe).success, true);
  assert.equal(ClientQuestionSchema.safeParse({ ...safe, correctOptionId: 'a' }).success, false);
});

test('answer contract ignores client-claimed scores but validates the answer fields', () => {
  const result = AnswerSubmissionSchema.safeParse({
    roundId: 'round-1',
    questionId: 'q-1',
    selectedOptionId: 'a',
    clientClaimedScore: 9999
  });
  assert.equal(result.success, true);
  if (result.success) assert.equal('clientClaimedScore' in result.data, false);
});

test('RTL-sensitive OTP fields and timers keep explicit LTR isolation', async () => {
  const [screens, bidiFields, css] = await Promise.all([
    readFile(new URL('../../../apps/web/src/components/GameScreens.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../../../apps/web/src/components/BidiFields.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../../../apps/web/app/globals.css', import.meta.url), 'utf8')
  ]);
  assert.match(screens, /dir="ltr"[^>]*className="tabular-bidi"/);
  assert.match(bidiFields, /dir="ltr"/);
  assert.match(bidiFields, /autoComplete="one-time-code"/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
});

test('shared alert dispatcher preserves inbox entries during in-duel DND', () => {
  const preferences = {
    opponent_turn_completed: true,
    friend_invite: true,
    match_finished: true,
    daily_limit_reset: true,
    dndDuringDuel: true,
    muteAll: false
  };
  assert.deepEqual(
    dispatchAlertEvent('opponent_turn_completed', preferences, true),
    { storedInInbox: true, showedBanner: false, playedSound: false, reason: 'SUPPRESSED_BY_DND' }
  );
});

test('shared alert dispatcher drops disabled non-critical notifications', () => {
  const preferences = {
    opponent_turn_completed: true,
    friend_invite: false,
    match_finished: true,
    daily_limit_reset: true,
    dndDuringDuel: false,
    muteAll: false
  };
  assert.deepEqual(
    dispatchAlertEvent('friend_invite', preferences, false),
    { storedInInbox: false, showedBanner: false, playedSound: false, reason: 'DISABLED_BY_PREF' }
  );
});
