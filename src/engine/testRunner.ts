import {
  AVATAR_CATALOG,
  DAILY_FREE_MATCH_LIMIT,
  DEFAULT_LOADOUT,
  DUEL_DURATION_MS,
  NETWORK_GRACE_MS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  STITCH_SLOTS,
  SmsOtpProviderStub,
  checkLocaleParity,
  createOtpChallenge,
  dispatchAlertEvent,
  getLocaleDir,
  randomizeOwnedAvatar,
  requestOtpResend,
  serverValidateAndEquipAvatar,
  startAuthoritativeDuelRound,
  submitAuthoritativeAnswer,
  verifyOtpChallenge,
  type EconomyState
} from './mockBackend';

export interface TestResult {
  id: string;
  suite: 'i18n' | 'RTL/LTR' | 'OTP' | 'Avatar' | 'Anti-Cheat' | 'Alerts';
  title: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

function runCheck(
  id: string,
  suite: TestResult['suite'],
  title: string,
  fn: () => { passed: boolean; detail: string }
): TestResult {
  const start = performance.now();
  try {
    const out = fn();
    return {
      id,
      suite,
      title,
      passed: out.passed,
      detail: out.detail,
      durationMs: Number((performance.now() - start).toFixed(2))
    };
  } catch (err) {
    return {
      id,
      suite,
      title,
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
      durationMs: Number((performance.now() - start).toFixed(2))
    };
  }
}

export function runAllMockTests(): TestResult[] {
  const results: TestResult[] = [];

  results.push(
    runCheck('i18n-key-parity', 'i18n', 'fa.json & en.json exact key parity', () => {
      const r = checkLocaleParity();
      const passed = r.missingInFa.length === 0 && r.missingInEn.length === 0;
      return {
        passed,
        detail: passed
          ? `fa=${r.faKeyCount} keys, en=${r.enKeyCount} keys (0 missing)`
          : `missingInFa=${r.missingInFa.join(',')} missingInEn=${r.missingInEn.join(',')}`
      };
    })
  );

  results.push(
    runCheck('i18n-fa-no-english', 'i18n', 'Zero English / parenthetical Latin inside fa.json', () => {
      const r = checkLocaleParity();
      const passed = r.parentheticalLatin.length === 0;
      return {
        passed,
        detail: passed ? '0 Latin/bilingual leaks detected in fa.json' : r.parentheticalLatin.join(' | ')
      };
    })
  );

  results.push(
    runCheck('i18n-placeholders', 'i18n', 'Interpolation {token} consistency across locales', () => {
      const r = checkLocaleParity();
      const passed = r.placeholderMismatches.length === 0;
      return {
        passed,
        detail: passed ? 'All placeholder tokens match 1:1' : r.placeholderMismatches.join(' | ')
      };
    })
  );

  results.push(
    runCheck('rtl-direction-map', 'RTL/LTR', 'Language to dir mapping (fa->rtl, en->ltr)', () => {
      const ok = getLocaleDir('fa') === 'rtl' && getLocaleDir('en') === 'ltr';
      return {
        passed: ok,
        detail: `fa -> "${getLocaleDir('fa')}", en -> "${getLocaleDir('en')}"`
      };
    })
  );

  results.push(
    runCheck('rtl-slot-contract', 'RTL/LTR', 'Stitch baseline data-slot registry locked', () => {
      const hasAll = STITCH_SLOTS.length >= 6 && STITCH_SLOTS.includes('lobby-shell');
      return {
        passed: hasAll,
        detail: `${STITCH_SLOTS.length} required slots registered: ${STITCH_SLOTS.join(', ')}`
      };
    })
  );

  results.push(
    runCheck('otp-incomplete', 'OTP', 'Incomplete (< 6 digit) code rejected safely', () => {
      const ch = createOtpChallenge('user@example.com', 1000, '482915');
      const res = verifyOtpChallenge(ch, '482', 2000);
      const passed = !res.ok && res.error === 'INCOMPLETE' && res.attemptsRemaining === OTP_MAX_ATTEMPTS;
      return {
        passed,
        detail: `error=${res.error}, attemptsRemaining=${res.attemptsRemaining}`
      };
    })
  );

  results.push(
    runCheck('otp-lockout', 'OTP', '5 failed attempts trigger LOCKED state', () => {
      let ch = createOtpChallenge('user@example.com', 1000, '482915');
      let last = verifyOtpChallenge(ch, '000000', 2000);
      for (let i = 0; i < OTP_MAX_ATTEMPTS - 1; i++) {
        ch = last.nextState;
        last = verifyOtpChallenge(ch, '000000', 2000 + i);
      }
      const afterValid = verifyOtpChallenge(last.nextState, '482915', 3000);
      const passed = !last.ok && last.error === 'LOCKED' && !afterValid.ok && afterValid.error === 'LOCKED';
      return {
        passed,
        detail: `5th failure=${last.error}; valid code while locked=${afterValid.error}`
      };
    })
  );

  results.push(
    runCheck('otp-expired', 'OTP', 'Expired OTP rejected past 120s TTL', () => {
      const ch = createOtpChallenge('user@example.com', 1000, '482915');
      const res = verifyOtpChallenge(ch, '482915', 1000 + OTP_TTL_MS + 1);
      const passed = !res.ok && res.error === 'EXPIRED';
      return { passed, detail: `code=${res.error} at +${(OTP_TTL_MS + 1) / 1000}s` };
    })
  );

  results.push(
    runCheck('otp-resend-cooldown', 'OTP', 'Resend blocked during 30s cooldown window', () => {
      const ch = createOtpChallenge('user@example.com', 1000, '482915');
      const early = requestOtpResend(ch, 15_000);
      const allowed = requestOtpResend(ch, 32_000, '918273');
      const passed = !early.result.ok && early.result.code === 'COOLDOWN_ACTIVE' && allowed.result.ok;
      return {
        passed,
        detail: `at 15s=${early.result.code}; at 32s=${allowed.result.code}`
      };
    })
  );

  results.push(
    runCheck('otp-sms-stub', 'OTP', 'SMS OTP stub returns controlled error code', () => {
      const stub = new SmsOtpProviderStub();
      const res = stub.sendCode('+989120000000', Date.now());
      const passed = !res.ok && res.code === 'SMS_PROVIDER_NOT_CONFIGURED';
      return { passed, detail: `ok=${res.ok}, code=${res.code}` };
    })
  );

  results.push(
    runCheck('avatar-randomize-owned', 'Avatar', 'Randomize picks strictly owned items (50 runs)', () => {
      let lockedFound = 0;
      for (let i = 0; i < 50; i++) {
        const loadout = randomizeOwnedAvatar();
        for (const id of Object.values(loadout)) {
          const item = AVATAR_CATALOG.find((x) => x.id === id);
          if (!item?.owned) lockedFound++;
        }
      }
      return {
        passed: lockedFound === 0,
        detail: `50 randomized loadouts checked, locked items picked=${lockedFound}`
      };
    })
  );

  results.push(
    runCheck('avatar-reject-locked', 'Avatar', 'Server rejects forged locked hat/frame equip', () => {
      const forged = { ...DEFAULT_LOADOUT, hat: 'hat_crown' };
      const res = serverValidateAndEquipAvatar(forged);
      const passed = !res.ok && res.code === 'ITEM_LOCKED' && res.rejectedItemId === 'hat_crown';
      return {
        passed,
        detail: `code=${res.code}, rejectedItemId=${res.rejectedItemId}`
      };
    })
  );

  results.push(
    runCheck('avatar-save-owned', 'Avatar', 'Valid owned 6-layer avatar saves cleanly', () => {
      const res = serverValidateAndEquipAvatar(DEFAULT_LOADOUT);
      return { passed: res.ok && res.code === 'EQUIPPED', detail: `code=${res.code}` };
    })
  );

  results.push(
    runCheck('anticheat-no-answer-leak', 'Anti-Cheat', 'ClientQuestionDTO omits correct answer fields', () => {
      const eco: EconomyState = {
        coins: 500,
        energy: 5,
        maxEnergy: 5,
        matchesUsedToday: 0,
        dailyLimit: DAILY_FREE_MATCH_LIMIT,
        lastResetKey: '2026-12-27'
      };
      const start = startAuthoritativeDuelRound(eco, 1_700_000_000_000);
      const keys = Object.keys(start.clientPayload || {});
      const forbidden = ['correctOptionId', 'correctAnswerId', 'answerIndex', 'isCorrect', 'explanation'];
      const leaked = forbidden.filter((k) => keys.includes(k));
      return {
        passed: start.ok && leaked.length === 0,
        detail: leaked.length === 0 ? `DTO keys safe: [${keys.join(', ')}]` : `LEAKED: ${leaked.join(', ')}`
      };
    })
  );

  results.push(
    runCheck('anticheat-expired-submit', 'Anti-Cheat', 'Answer after deadline + grace rejected (0 pts)', () => {
      const eco: EconomyState = {
        coins: 500,
        energy: 5,
        maxEnergy: 5,
        matchesUsedToday: 0,
        dailyLimit: DAILY_FREE_MATCH_LIMIT,
        lastResetKey: '2026-12-27'
      };
      const t0 = 1_700_000_000_000;
      const start = startAuthoritativeDuelRound(eco, t0);
      const res = submitAuthoritativeAnswer(
        start.serverRecord!,
        'player_1',
        'a',
        t0 + DUEL_DURATION_MS + NETWORK_GRACE_MS + 50
      );
      const passed = !res.ok && res.code === 'EXPIRED_SUBMISSION' && res.scoreDelta === 0;
      return { passed, detail: `code=${res.code}, scoreDelta=${res.scoreDelta}` };
    })
  );

  results.push(
    runCheck('anticheat-replay-blocked', 'Anti-Cheat', 'Duplicate replay submission blocked idempotently', () => {
      const eco: EconomyState = {
        coins: 500,
        energy: 5,
        maxEnergy: 5,
        matchesUsedToday: 0,
        dailyLimit: DAILY_FREE_MATCH_LIMIT,
        lastResetKey: '2026-12-27'
      };
      const t0 = 1_700_000_000_000;
      const start = startAuthoritativeDuelRound(eco, t0);
      const first = submitAuthoritativeAnswer(start.serverRecord!, 'player_1', 'a', t0 + 2000);
      const replay = submitAuthoritativeAnswer(start.serverRecord!, 'player_1', 'a', t0 + 2100);
      const passed = first.ok && !replay.ok && replay.code === 'DUPLICATE_SUBMISSION' && replay.scoreDelta === 0;
      return {
        passed,
        detail: `first=${first.code} (+${first.scoreDelta}), replay=${replay.code} (+${replay.scoreDelta})`
      };
    })
  );

  results.push(
    runCheck('anticheat-tampered-ignored', 'Anti-Cheat', 'Client tampered score field ignored completely', () => {
      const eco: EconomyState = {
        coins: 500,
        energy: 5,
        maxEnergy: 5,
        matchesUsedToday: 0,
        dailyLimit: DAILY_FREE_MATCH_LIMIT,
        lastResetKey: '2026-12-27'
      };
      const t0 = 1_700_000_000_000;
      const start = startAuthoritativeDuelRound(eco, t0);
      const res = submitAuthoritativeAnswer(start.serverRecord!, 'player_1', 'c', t0 + 1000, {
        clientClaimedScore: 9999,
        clientElapsedMs: 1
      });
      const passed = res.ok && !res.isCorrect && res.scoreDelta === 0 && res.ignoredTamperedFields;
      return {
        passed,
        detail: `ignoredTamperedFields=${res.ignoredTamperedFields}, awarded=${res.scoreDelta}`
      };
    })
  );

  results.push(
    runCheck('anticheat-economy-bounds', 'Anti-Cheat', 'Energy & daily cap block negative balances', () => {
      const lowEnergy: EconomyState = {
        coins: 100,
        energy: 0,
        maxEnergy: 5,
        matchesUsedToday: 1,
        dailyLimit: 5,
        lastResetKey: '2026-12-27'
      };
      const capped: EconomyState = {
        coins: 100,
        energy: 5,
        maxEnergy: 5,
        matchesUsedToday: 5,
        dailyLimit: 5,
        lastResetKey: '2026-12-27'
      };
      const now = Date.UTC(2026, 11, 27, 10, 0, 0);
      const r1 = startAuthoritativeDuelRound(lowEnergy, now);
      const r2 = startAuthoritativeDuelRound(capped, now);
      const passed = !r1.ok && r1.error === 'INSUFFICIENT_ENERGY' && !r2.ok && r2.error === 'DAILY_LIMIT_REACHED';
      return {
        passed,
        detail: `lowEnergy=${r1.error}, dailyCap=${r2.error}`
      };
    })
  );

  results.push(
    runCheck('alerts-dnd-silent', 'Alerts', 'In-duel DND saves to inbox silently (no banner/SFX)', () => {
      const out = dispatchAlertEvent(
        'opponent_turn_completed',
        {
          opponent_turn_completed: true,
          friend_invite: true,
          match_finished: true,
          daily_limit_reset: true,
          dndDuringDuel: true,
          muteAll: false
        },
        true,
        Date.now()
      );
      const passed =
        out.storedInInbox && !out.showedBanner && !out.playedSound && out.reason === 'SUPPRESSED_BY_DND';
      return {
        passed,
        detail: `inbox=${out.storedInInbox}, banner=${out.showedBanner}, sound=${out.playedSound}, reason=${out.reason}`
      };
    })
  );

  results.push(
    runCheck('alerts-pref-disabled', 'Alerts', 'Muted preference blocks alert cleanly', () => {
      const out = dispatchAlertEvent(
        'friend_invite',
        {
          opponent_turn_completed: true,
          friend_invite: false,
          match_finished: true,
          daily_limit_reset: true,
          dndDuringDuel: false,
          muteAll: false
        },
        false,
        Date.now()
      );
      const passed = !out.storedInInbox && !out.showedBanner && out.reason === 'DISABLED_BY_PREF';
      return {
        passed,
        detail: `inbox=${out.storedInInbox}, reason=${out.reason}`
      };
    })
  );

  return results;
}
