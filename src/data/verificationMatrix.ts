export interface MatrixCase {
  id: string;
  suite: 'i18n' | 'RTL/LTR' | 'OTP' | 'Avatar' | 'Anti-Cheat' | 'Alerts';
  title: string;
  steps: string;
  expected: string;
  automatedId: string;
}

export const VERIFICATION_MATRIX: MatrixCase[] = [
  {
    id: 'QA-01',
    suite: 'i18n',
    title: 'Locale key parity between fa.json and en.json',
    steps: 'Compare flattened dot-keys recursively across both locale files.',
    expected: 'Zero missing keys and zero extra orphan keys in either locale.',
    automatedId: 'i18n-key-parity'
  },
  {
    id: 'QA-02',
    suite: 'i18n',
    title: 'Zero bilingual or parenthetical English inside Persian UI',
    steps: 'Scan every string value in fa.json for Latin words or parenthetical English tokens.',
    expected: '0 matches found; interpolation tokens like {current} are allowed.',
    automatedId: 'i18n-fa-no-english'
  },
  {
    id: 'QA-03',
    suite: 'i18n',
    title: 'Interpolation placeholder consistency',
    steps: 'Verify every {token} in en.json exists identically in fa.json.',
    expected: 'All placeholders match 1:1 with zero broken substitutions.',
    automatedId: 'i18n-placeholders'
  },
  {
    id: 'QA-04',
    suite: 'RTL/LTR',
    title: 'Dynamic html[lang] and html[dir] switching',
    steps: 'Toggle language fa <-> en inside Lobby simulator and inspect root attributes.',
    expected: 'fa sets lang="fa" dir="rtl"; en sets lang="en" dir="ltr" with zero reload.',
    automatedId: 'rtl-direction-map'
  },
  {
    id: 'QA-05',
    suite: 'RTL/LTR',
    title: 'Bidi-safe numeric & email isolation inside RTL',
    steps: 'Render OTP inputs, countdown timers, and email destination inside Persian RTL mode.',
    expected: 'Inputs and timers stay explicitly dir="ltr" with tabular-nums alignment.',
    automatedId: 'rtl-slot-contract'
  },
  {
    id: 'QA-06',
    suite: 'OTP',
    title: 'Incomplete OTP submission blocked',
    steps: 'Submit fewer than 6 digits on the OTP verification screen.',
    expected: 'Returns INCOMPLETE error without consuming an attempt.',
    automatedId: 'otp-incomplete'
  },
  {
    id: 'QA-07',
    suite: 'OTP',
    title: 'Invalid code decrements remaining attempts & triggers lockout',
    steps: 'Submit wrong 6-digit codes 5 consecutive times.',
    expected: 'Attempts drop 5 -> 0; 5th failure transitions state to LOCKED even for valid code.',
    automatedId: 'otp-lockout'
  },
  {
    id: 'QA-08',
    suite: 'OTP',
    title: 'Expired code rejection',
    steps: 'Advance server clock past 120s TTL and submit the originally valid code.',
    expected: 'Returns EXPIRED error and prompts user to request a new code.',
    automatedId: 'otp-expired'
  },
  {
    id: 'QA-09',
    suite: 'OTP',
    title: 'Resend cooldown enforcement',
    steps: 'Click Resend Code within 30s of the previous issuance.',
    expected: 'Server blocks resend with COOLDOWN_ACTIVE and preserves remaining timer.',
    automatedId: 'otp-resend-cooldown'
  },
  {
    id: 'QA-10',
    suite: 'OTP',
    title: 'SMS OTP stubbed interface returns controlled error',
    steps: 'Call SmsOtpProviderStub.sendCode() with a valid phone number.',
    expected: 'Returns ok:false and code SMS_PROVIDER_NOT_CONFIGURED (no crash or fake success).',
    automatedId: 'otp-sms-stub'
  },
  {
    id: 'QA-11',
    suite: 'Avatar',
    title: 'Randomize selects strictly owned items',
    steps: 'Run avatar randomize 50 consecutive times across all 6 layers.',
    expected: '0 locked items selected in any of the 50 runs.',
    automatedId: 'avatar-randomize-owned'
  },
  {
    id: 'QA-12',
    suite: 'Avatar',
    title: 'Server rejects forged locked item equip',
    steps: 'POST avatar save payload containing a locked hat or frame ID.',
    expected: 'Returns ok:false with code ITEM_LOCKED and preserves previous equipped avatar.',
    automatedId: 'avatar-reject-locked'
  },
  {
    id: 'QA-13',
    suite: 'Avatar',
    title: 'Valid owned loadout saves and equips cleanly',
    steps: 'Equip owned hat, hair style, hair color, eye color, mouth, and frame.',
    expected: 'Returns ok:true and persists all 6 layers.',
    automatedId: 'avatar-save-owned'
  },
  {
    id: 'QA-14',
    suite: 'Anti-Cheat',
    title: 'Active duel DTO omits correct answer fields',
    steps: 'Start a duel round and inspect the raw JSON returned to the client.',
    expected: 'Payload omits correctOptionId, answerIndex, isCorrect, and explanation.',
    automatedId: 'anticheat-no-answer-leak'
  },
  {
    id: 'QA-15',
    suite: 'Anti-Cheat',
    title: 'Expired answer submission rejected beyond grace window',
    steps: 'Submit answer after deadline + 1200ms network grace.',
    expected: 'Returns EXPIRED_SUBMISSION with scoreDelta = 0.',
    automatedId: 'anticheat-expired-submit'
  },
  {
    id: 'QA-16',
    suite: 'Anti-Cheat',
    title: 'Replay / duplicate answer blocked idempotently',
    steps: 'Submit the exact same roundId + questionId twice.',
    expected: 'Second call returns DUPLICATE_SUBMISSION and grants 0 additional points.',
    automatedId: 'anticheat-replay-blocked'
  },
  {
    id: 'QA-17',
    suite: 'Anti-Cheat',
    title: 'Client-tampered score field ignored completely',
    steps: 'Submit a wrong answer while attaching clientClaimedScore: 9999.',
    expected: 'Server ignores tampered score and awards 0 points.',
    automatedId: 'anticheat-tampered-ignored'
  },
  {
    id: 'QA-18',
    suite: 'Anti-Cheat',
    title: 'Energy deduction and daily match cap prevent negative balance',
    steps: 'Attempt starting matches past remaining energy or daily free limit.',
    expected: 'Returns INSUFFICIENT_ENERGY or DAILY_LIMIT_REACHED; balances never go negative.',
    automatedId: 'anticheat-economy-bounds'
  },
  {
    id: 'QA-19',
    suite: 'Alerts',
    title: 'In-duel DND silences toast/sound but preserves inbox entry',
    steps: 'Dispatch opponent_turn_completed while inActiveDuel=true and dndDuringDuel=true.',
    expected: 'storedInInbox=true, showedBanner=false, playedSound=false.',
    automatedId: 'alerts-dnd-silent'
  },
  {
    id: 'QA-20',
    suite: 'Alerts',
    title: 'Disabled preference blocks non-critical alert completely',
    steps: 'Mute friend_invite in preferences and dispatch a friend_invite event.',
    expected: 'storedInInbox=false, showedBanner=false, reason="DISABLED_BY_PREF".',
    automatedId: 'alerts-pref-disabled'
  }
];
