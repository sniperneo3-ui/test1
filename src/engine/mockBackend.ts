import faLocale from '../locales/fa.json';
import enLocale from '../locales/en.json';

export type LocaleCode = 'fa' | 'en';

export const STITCH_SLOTS = [
  'lobby-shell',
  'lobby-topbar',
  'lobby-currencies',
  'lobby-hero-cta',
  'lobby-active-turns',
  'lobby-bottom-nav'
] as const;

export function getLocaleDir(lang: LocaleCode): 'rtl' | 'ltr' {
  return lang === 'fa' ? 'rtl' : 'ltr';
}

export function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v as Record<string, unknown>, key));
    } else if (typeof v === 'string') {
      out[key] = v;
    }
  }
  return out;
}

export function checkLocaleParity() {
  const faFlat = flattenKeys(faLocale as unknown as Record<string, unknown>);
  const enFlat = flattenKeys(enLocale as unknown as Record<string, unknown>);
  const missingInFa = Object.keys(enFlat).filter((k) => !(k in faFlat));
  const missingInEn = Object.keys(faFlat).filter((k) => !(k in enFlat));
  const parentheticalLatin: string[] = [];
  const placeholderMismatches: string[] = [];

  for (const [k, val] of Object.entries(faFlat)) {
    // Strip legitimate {token} placeholders before scanning for Latin leaks
    const stripped = val.replace(/\{[a-zA-Z0-9_]+\}/g, '');
    if (/[A-Za-z]{2,}/.test(stripped)) {
      parentheticalLatin.push(`${k}: "${val}"`);
    }
  }

  for (const key of Object.keys(enFlat)) {
    if (!(key in faFlat)) continue;
    const enTokens = (enFlat[key].match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
    const faTokens = (faFlat[key].match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
    if (enTokens !== faTokens) {
      placeholderMismatches.push(`${key} (en:[${enTokens}] vs fa:[${faTokens}])`);
    }
  }

  return {
    faKeyCount: Object.keys(faFlat).length,
    enKeyCount: Object.keys(enFlat).length,
    missingInFa,
    missingInEn,
    parentheticalLatin,
    placeholderMismatches
  };
}

/* =========================================================
   OTP Provider Interface & Mock State Machine
   SMS OTP is explicitly out of scope and stubbed cleanly.
   ========================================================= */
export interface OtpSendResult {
  ok: boolean;
  code: 'SENT' | 'COOLDOWN_ACTIVE' | 'SMS_PROVIDER_NOT_CONFIGURED';
  expiresAtMs?: number;
  resendAvailableAtMs?: number;
}

export interface OtpProvider {
  channel: 'email' | 'sms';
  sendCode(target: string, nowMs: number): OtpSendResult;
}

export class SmsOtpProviderStub implements OtpProvider {
  channel: 'sms' = 'sms';
  sendCode(_target: string, _nowMs: number): OtpSendResult {
    return { ok: false, code: 'SMS_PROVIDER_NOT_CONFIGURED' };
  }
}

export const OTP_TTL_MS = 120_000;
export const OTP_RESEND_COOLDOWN_MS = 30_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCKOUT_MS = 15 * 60_000;

export interface OtpChallengeState {
  target: string;
  channel: 'email' | 'sms';
  // Simulated digest (in prod: HMAC-SHA256 with server secret + timingSafeEqual)
  codeDigest: string;
  debugMockCode: string;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  attemptsUsed: number;
  lockedUntilMs: number | null;
  verified: boolean;
}

function mockDigest(code: string, target: string): string {
  // Deterministic lightweight hash for browser simulation only
  const input = `${target}::${code}::mock-salt-v1`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}

export function createOtpChallenge(
  target: string,
  nowMs: number,
  fixedCode?: string
): OtpChallengeState {
  const code = fixedCode ?? '482915';
  return {
    target,
    channel: 'email',
    codeDigest: mockDigest(code, target),
    debugMockCode: code,
    expiresAtMs: nowMs + OTP_TTL_MS,
    resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_MS,
    attemptsUsed: 0,
    lockedUntilMs: null,
    verified: false
  };
}

export type OtpVerifyError = 'INCOMPLETE' | 'INVALID' | 'EXPIRED' | 'LOCKED';

export interface OtpVerifyResult {
  ok: boolean;
  error?: OtpVerifyError;
  nextState: OtpChallengeState;
  attemptsRemaining: number;
}

export function verifyOtpChallenge(
  state: OtpChallengeState,
  entered: string,
  nowMs: number
): OtpVerifyResult {
  if (state.lockedUntilMs && nowMs < state.lockedUntilMs) {
    return { ok: false, error: 'LOCKED', nextState: state, attemptsRemaining: 0 };
  }

  const clean = entered.replace(/\D/g, '');
  if (clean.length !== 6) {
    return {
      ok: false,
      error: 'INCOMPLETE',
      nextState: state,
      attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - state.attemptsUsed)
    };
  }

  if (nowMs > state.expiresAtMs) {
    return {
      ok: false,
      error: 'EXPIRED',
      nextState: state,
      attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - state.attemptsUsed)
    };
  }

  const expected = state.codeDigest;
  const actual = mockDigest(clean, state.target);
  if (actual !== expected) {
    const nextAttempts = state.attemptsUsed + 1;
    const isLocked = nextAttempts >= OTP_MAX_ATTEMPTS;
    const nextState: OtpChallengeState = {
      ...state,
      attemptsUsed: nextAttempts,
      lockedUntilMs: isLocked ? nowMs + OTP_LOCKOUT_MS : null
    };
    return {
      ok: false,
      error: isLocked ? 'LOCKED' : 'INVALID',
      nextState,
      attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)
    };
  }

  return {
    ok: true,
    nextState: { ...state, verified: true, attemptsUsed: 0, lockedUntilMs: null },
    attemptsRemaining: OTP_MAX_ATTEMPTS
  };
}

export function requestOtpResend(
  state: OtpChallengeState,
  nowMs: number,
  nextCode?: string
): { result: OtpSendResult; nextState: OtpChallengeState } {
  if (nowMs < state.resendAvailableAtMs) {
    return {
      result: { ok: false, code: 'COOLDOWN_ACTIVE', resendAvailableAtMs: state.resendAvailableAtMs },
      nextState: state
    };
  }
  const fresh = createOtpChallenge(state.target, nowMs, nextCode ?? String(Math.floor(100000 + Math.random() * 900000)));
  return {
    result: {
      ok: true,
      code: 'SENT',
      expiresAtMs: fresh.expiresAtMs,
      resendAvailableAtMs: fresh.resendAvailableAtMs
    },
    nextState: fresh
  };
}

/* =========================================================
   Avatar Builder Catalog & Server Ownership Validator
   ========================================================= */
export type AvatarLayer = 'frame' | 'hairStyle' | 'hairColor' | 'eyeColor' | 'mouth' | 'hat';

export interface AvatarItem {
  id: string;
  layer: AvatarLayer;
  labelKey: string;
  value: string;
  owned: boolean;
}

export interface AvatarLoadout {
  frame: string;
  hairStyle: string;
  hairColor: string;
  eyeColor: string;
  mouth: string;
  hat: string;
}

export const AVATAR_CATALOG: AvatarItem[] = [
  { id: 'frame_royal', layer: 'frame', labelKey: 'frameRoyal', value: '#1d4ed8', owned: true },
  { id: 'frame_emerald', layer: 'frame', labelKey: 'frameEmerald', value: '#047857', owned: true },
  { id: 'frame_slate', layer: 'frame', labelKey: 'frameSlate', value: '#334155', owned: true },
  { id: 'frame_gold', layer: 'frame', labelKey: 'frameGold', value: '#b45309', owned: false },

  { id: 'hair_short', layer: 'hairStyle', labelKey: 'hairShort', value: 'short', owned: true },
  { id: 'hair_wavy', layer: 'hairStyle', labelKey: 'hairWavy', value: 'wavy', owned: true },
  { id: 'hair_top', layer: 'hairStyle', labelKey: 'hairTop', value: 'top', owned: false },

  { id: 'hcolor_obsidian', layer: 'hairColor', labelKey: 'hcolorObsidian', value: '#1e293b', owned: true },
  { id: 'hcolor_chestnut', layer: 'hairColor', labelKey: 'hcolorChestnut', value: '#78350f', owned: true },
  { id: 'hcolor_sand', layer: 'hairColor', labelKey: 'hcolorSand', value: '#ca8a04', owned: true },
  { id: 'hcolor_silver', layer: 'hairColor', labelKey: 'hcolorSilver', value: '#94a3b8', owned: false },

  { id: 'eye_espresso', layer: 'eyeColor', labelKey: 'eyeEspresso', value: '#451a03', owned: true },
  { id: 'eye_cobalt', layer: 'eyeColor', labelKey: 'eyeCobalt', value: '#1d4ed8', owned: true },
  { id: 'eye_hazel', layer: 'eyeColor', labelKey: 'eyeHazel', value: '#15803d', owned: true },

  { id: 'mouth_smile', layer: 'mouth', labelKey: 'mouthSmile', value: 'smile', owned: true },
  { id: 'mouth_calm', layer: 'mouth', labelKey: 'mouthCalm', value: 'calm', owned: true },
  { id: 'mouth_excited', layer: 'mouth', labelKey: 'mouthExcited', value: 'excited', owned: false },

  { id: 'hat_none', layer: 'hat', labelKey: 'hatNone', value: 'none', owned: true },
  { id: 'hat_cap', layer: 'hat', labelKey: 'hatCap', value: 'cap', owned: true },
  { id: 'hat_turban', layer: 'hat', labelKey: 'hatTurban', value: 'turban', owned: false },
  { id: 'hat_crown', layer: 'hat', labelKey: 'hatCrown', value: 'crown', owned: false }
];

export const DEFAULT_LOADOUT: AvatarLoadout = {
  frame: 'frame_royal',
  hairStyle: 'hair_short',
  hairColor: 'hcolor_obsidian',
  eyeColor: 'eye_espresso',
  mouth: 'mouth_smile',
  hat: 'hat_none'
};

export function randomizeOwnedAvatar(): AvatarLoadout {
  const pick = (layer: AvatarLayer) => {
    const pool = AVATAR_CATALOG.filter((i) => i.layer === layer && i.owned);
    return pool[Math.floor(Math.random() * pool.length)].id;
  };
  return {
    frame: pick('frame'),
    hairStyle: pick('hairStyle'),
    hairColor: pick('hairColor'),
    eyeColor: pick('eyeColor'),
    mouth: pick('mouth'),
    hat: pick('hat')
  };
}

export function serverValidateAndEquipAvatar(loadout: AvatarLoadout): {
  ok: boolean;
  code: 'EQUIPPED' | 'ITEM_LOCKED' | 'INVALID_ITEM';
  rejectedItemId?: string;
} {
  const entries = Object.entries(loadout) as [AvatarLayer, string][];
  for (const [layer, itemId] of entries) {
    const found = AVATAR_CATALOG.find((i) => i.id === itemId && i.layer === layer);
    if (!found) return { ok: false, code: 'INVALID_ITEM', rejectedItemId: itemId };
    if (!found.owned) return { ok: false, code: 'ITEM_LOCKED', rejectedItemId: itemId };
  }
  return { ok: true, code: 'EQUIPPED' };
}

/* =========================================================
   Server-Authoritative Anti-Cheat Duel & Economy Engine
   ========================================================= */
export interface ServerQuestion {
  id: string;
  text: { fa: string; en: string };
  options: { id: string; label: { fa: string; en: string } }[];
  correctOptionId: string;
  explanation: { fa: string; en: string };
}

// Client DTO strictly omits correctOptionId and explanation
export interface ClientQuestionDTO {
  roundId: string;
  questionId: string;
  text: { fa: string; en: string };
  options: { id: string; label: { fa: string; en: string } }[];
  deadlineAtMs: number;
  durationMs: number;
}

export const DUEL_DURATION_MS = 15_000;
export const NETWORK_GRACE_MS = 1_200;
export const MATCH_ENERGY_COST = 1;
export const DAILY_FREE_MATCH_LIMIT = 5;

const QUESTION_BANK: ServerQuestion[] = [
  {
    id: 'q_persia_01',
    text: {
      fa: 'کدام شهر به عنوان پایتخت فرهنگی و تاریخی ایران در دوره صفویه شناخته می‌شود؟',
      en: 'Which city served as the famed cultural capital of Safavid Persia?'
    },
    options: [
      { id: 'a', label: { fa: 'اصفهان', en: 'Isfahan' } },
      { id: 'b', label: { fa: 'ساری', en: 'Sari' } },
      { id: 'c', label: { fa: 'کرمان', en: 'Kerman' } },
      { id: 'd', label: { fa: 'زاهدان', en: 'Zahedan' } }
    ],
    correctOptionId: 'a',
    explanation: {
      fa: 'اصفهان در دوران شاه عباس اول صفوی به عنوان پایتخت شکوفا شد.',
      en: 'Isfahan flourished as the Safavid capital under Shah Abbas I.'
    }
  },
  {
    id: 'q_sci_02',
    text: {
      fa: 'نماد شیمیایی عنصر طلا کدام است؟',
      en: 'What is the chemical symbol for gold?'
    },
    options: [
      { id: 'a', label: { fa: 'Ag', en: 'Ag' } },
      { id: 'b', label: { fa: 'Au', en: 'Au' } },
      { id: 'c', label: { fa: 'Gd', en: 'Gd' } },
      { id: 'd', label: { fa: 'Go', en: 'Go' } }
    ],
    correctOptionId: 'b',
    explanation: {
      fa: 'نماد Au از واژه لاتین Aurum به معنای طلا گرفته شده است.',
      en: 'Au comes from the Latin word aurum, meaning shining dawn.'
    }
  }
];

export interface ServerRoundRecord {
  roundId: string;
  question: ServerQuestion;
  issuedAtMs: number;
  deadlineAtMs: number;
  submittedPlayerIds: Set<string>;
}

export interface EconomyState {
  coins: number;
  energy: number;
  maxEnergy: number;
  matchesUsedToday: number;
  dailyLimit: number;
  lastResetKey: string;
}

export function getTehranDayKey(nowMs: number): string {
  // Asia/Tehran is UTC+03:30 without DST since 2022
  const tehranMs = nowMs + 3.5 * 60 * 60 * 1000;
  return new Date(tehranMs).toISOString().slice(0, 10);
}

export function startAuthoritativeDuelRound(
  economy: EconomyState,
  nowMs: number,
  questionIndex = 0
): {
  ok: boolean;
  error?: 'INSUFFICIENT_ENERGY' | 'DAILY_LIMIT_REACHED';
  economy: EconomyState;
  clientPayload?: ClientQuestionDTO;
  serverRecord?: ServerRoundRecord;
} {
  const todayKey = getTehranDayKey(nowMs);
  const syncedEconomy =
    economy.lastResetKey !== todayKey
      ? { ...economy, matchesUsedToday: 0, energy: economy.maxEnergy, lastResetKey: todayKey }
      : economy;

  if (syncedEconomy.matchesUsedToday >= syncedEconomy.dailyLimit) {
    return { ok: false, error: 'DAILY_LIMIT_REACHED', economy: syncedEconomy };
  }
  if (syncedEconomy.energy < MATCH_ENERGY_COST) {
    return { ok: false, error: 'INSUFFICIENT_ENERGY', economy: syncedEconomy };
  }

  const q = QUESTION_BANK[questionIndex % QUESTION_BANK.length];
  const roundId = `rnd_${nowMs}_${Math.floor(Math.random() * 1000)}`;
  const serverRecord: ServerRoundRecord = {
    roundId,
    question: q,
    issuedAtMs: nowMs,
    deadlineAtMs: nowMs + DUEL_DURATION_MS,
    submittedPlayerIds: new Set<string>()
  };

  // Strict DTO projection — NEVER attach correctOptionId or explanation
  const clientPayload: ClientQuestionDTO = {
    roundId,
    questionId: q.id,
    text: q.text,
    options: q.options,
    deadlineAtMs: serverRecord.deadlineAtMs,
    durationMs: DUEL_DURATION_MS
  };

  return {
    ok: true,
    economy: {
      ...syncedEconomy,
      energy: syncedEconomy.energy - MATCH_ENERGY_COST,
      matchesUsedToday: syncedEconomy.matchesUsedToday + 1
    },
    clientPayload,
    serverRecord
  };
}

export interface SubmitAnswerResponse {
  ok: boolean;
  code: 'ACCEPTED' | 'EXPIRED_SUBMISSION' | 'DUPLICATE_SUBMISSION';
  isCorrect: boolean;
  scoreDelta: number;
  revealedCorrectOptionId?: string;
  explanation?: { fa: string; en: string };
  ignoredTamperedFields: boolean;
  serverElapsedMs: number;
}

export function submitAuthoritativeAnswer(
  record: ServerRoundRecord,
  playerId: string,
  selectedOptionId: string,
  serverNowMs: number,
  extraClientPayload?: { clientClaimedScore?: number; clientElapsedMs?: number }
): SubmitAnswerResponse {
  const ignoredTamperedFields = Boolean(
    extraClientPayload &&
      (extraClientPayload.clientClaimedScore !== undefined ||
        extraClientPayload.clientElapsedMs !== undefined)
  );
  const serverElapsedMs = Math.max(0, serverNowMs - record.issuedAtMs);

  if (record.submittedPlayerIds.has(playerId)) {
    return {
      ok: false,
      code: 'DUPLICATE_SUBMISSION',
      isCorrect: false,
      scoreDelta: 0,
      ignoredTamperedFields,
      serverElapsedMs
    };
  }

  if (serverNowMs > record.deadlineAtMs + NETWORK_GRACE_MS) {
    record.submittedPlayerIds.add(playerId);
    return {
      ok: false,
      code: 'EXPIRED_SUBMISSION',
      isCorrect: false,
      scoreDelta: 0,
      revealedCorrectOptionId: record.question.correctOptionId,
      explanation: record.question.explanation,
      ignoredTamperedFields,
      serverElapsedMs
    };
  }

  record.submittedPlayerIds.add(playerId);
  const isCorrect = selectedOptionId === record.question.correctOptionId;
  const remainingRatio = Math.max(0, (record.deadlineAtMs - serverNowMs) / DUEL_DURATION_MS);
  const scoreDelta = isCorrect ? Math.round(100 + remainingRatio * 50) : 0;

  return {
    ok: true,
    code: 'ACCEPTED',
    isCorrect,
    scoreDelta,
    revealedCorrectOptionId: record.question.correctOptionId,
    explanation: record.question.explanation,
    ignoredTamperedFields,
    serverElapsedMs
  };
}

/* =========================================================
   Alerts & DND Notification Dispatcher
   ========================================================= */
export type AlertEventType =
  | 'opponent_turn_completed'
  | 'friend_invite'
  | 'match_finished'
  | 'daily_limit_reset';

export interface AlertPreferences {
  opponent_turn_completed: boolean;
  friend_invite: boolean;
  match_finished: boolean;
  daily_limit_reset: boolean;
  dndDuringDuel: boolean;
  muteAll: boolean;
}

export interface AlertInboxEntry {
  id: string;
  type: AlertEventType;
  createdAtMs: number;
  read: boolean;
}

export interface DispatchOutcome {
  storedInInbox: boolean;
  showedBanner: boolean;
  playedSound: boolean;
  reason: 'DELIVERED' | 'SUPPRESSED_BY_DND' | 'DISABLED_BY_PREF' | 'DELIVERED_MUTED';
  entry?: AlertInboxEntry;
}

export function dispatchAlertEvent(
  type: AlertEventType,
  prefs: AlertPreferences,
  inActiveDuel: boolean,
  nowMs: number
): DispatchOutcome {
  if (!prefs[type]) {
    return {
      storedInInbox: false,
      showedBanner: false,
      playedSound: false,
      reason: 'DISABLED_BY_PREF'
    };
  }

  const entry: AlertInboxEntry = {
    id: `al_${type}_${nowMs}_${Math.floor(Math.random() * 999)}`,
    type,
    createdAtMs: nowMs,
    read: false
  };

  if (inActiveDuel && prefs.dndDuringDuel) {
    return {
      storedInInbox: true,
      showedBanner: false,
      playedSound: false,
      reason: 'SUPPRESSED_BY_DND',
      entry
    };
  }

  return {
    storedInInbox: true,
    showedBanner: true,
    playedSound: !prefs.muteAll,
    reason: prefs.muteAll ? 'DELIVERED_MUTED' : 'DELIVERED',
    entry
  };
}
