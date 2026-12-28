import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Coins,
  Lock,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Zap
} from 'lucide-react';
import faLocale from '../locales/fa.json';
import enLocale from '../locales/en.json';
import {
  AVATAR_CATALOG,
  DAILY_FREE_MATCH_LIMIT,
  DEFAULT_LOADOUT,
  SmsOtpProviderStub,
  createOtpChallenge,
  dispatchAlertEvent,
  getLocaleDir,
  getTehranDayKey,
  randomizeOwnedAvatar,
  requestOtpResend,
  serverValidateAndEquipAvatar,
  startAuthoritativeDuelRound,
  submitAuthoritativeAnswer,
  verifyOtpChallenge,
  type AlertEventType,
  type AlertInboxEntry,
  type AlertPreferences,
  type AvatarLayer,
  type AvatarLoadout,
  type ClientQuestionDTO,
  type DispatchOutcome,
  type EconomyState,
  type LocaleCode,
  type OtpChallengeState,
  type ServerRoundRecord,
  type SubmitAnswerResponse
} from '../engine/mockBackend';
import { AvatarSvg } from './AvatarSvg';

type SimTab = 'lobby' | 'otp' | 'avatar' | 'duel' | 'alerts';

export function SimulatorView() {
  const [simTab, setSimTab] = useState<SimTab>('lobby');
  const [lang, setLang] = useState<LocaleCode>('fa');
  const [showSlots, setShowSlots] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Audio / Haptic / Settings state
  const [sfxOn, setSfxOn] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [muteAll, setMuteAll] = useState(false);
  const [hapticFeedback, setHapticFeedback] = useState('');

  const t = lang === 'fa' ? faLocale : enLocale;
  const dir = getLocaleDir(lang);

  // OTP state
  const [otpTarget, setOtpTarget] = useState('player@example.com');
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeState>(() =>
    createOtpChallenge('player@example.com', Date.now(), '482915')
  );
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpMessage, setOtpMessage] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNow, setTickNow] = useState(() => Date.now());
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Avatar state
  const [avatarTab, setAvatarTab] = useState<AvatarLayer>('hat');
  const [draftAvatar, setDraftAvatar] = useState<AvatarLoadout>(DEFAULT_LOADOUT);
  const [equippedAvatar, setEquippedAvatar] = useState<AvatarLoadout>(DEFAULT_LOADOUT);
  const [avatarMsg, setAvatarMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Anti-Cheat Duel & Economy state
  const [economy, setEconomy] = useState<EconomyState>(() => ({
    coins: 420,
    energy: 5,
    maxEnergy: 5,
    matchesUsedToday: 1,
    dailyLimit: DAILY_FREE_MATCH_LIMIT,
    lastResetKey: getTehranDayKey(Date.now())
  }));
  const [roundIdx, setRoundIdx] = useState(0);
  const [activeDto, setActiveDto] = useState<ClientQuestionDTO | null>(null);
  const [serverRecord, setServerRecord] = useState<ServerRoundRecord | null>(null);
  const [selectedOpt, setSelectedOpt] = useState<string>('a');
  const [lastSubmit, setLastSubmit] = useState<SubmitAnswerResponse | null>(null);
  const [duelError, setDuelError] = useState<string | null>(null);
  const [scoreTotal, setScoreTotal] = useState(0);

  // Alerts & DND state
  const [inActiveDuel, setInActiveDuel] = useState(true);
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>({
    opponent_turn_completed: true,
    friend_invite: true,
    match_finished: true,
    daily_limit_reset: true,
    dndDuringDuel: true,
    muteAll: false
  });
  const [inbox, setInbox] = useState<AlertInboxEntry[]>([]);
  const [lastDispatch, setLastDispatch] = useState<DispatchOutcome | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const effectiveNow = tickNow + clockOffsetMs;
  const otpExpiresSec = Math.max(0, Math.ceil((otpChallenge.expiresAtMs - effectiveNow) / 1000));
  const otpResendSec = Math.max(0, Math.ceil((otpChallenge.resendAvailableAtMs - effectiveNow) / 1000));
  const duelTimeLeftSec = activeDto
    ? Math.max(0, Math.ceil((activeDto.deadlineAtMs - tickNow) / 1000))
    : 0;

  const slotBadge = (slotName: string) =>
    showSlots ? (
      <span
        dir="ltr"
        className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-900/80 text-sky-200 border border-white/15 inline-block mb-1"
      >
        data-slot=&quot;{slotName}&quot;
      </span>
    ) : null;

  const handleHapticTest = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([40, 30, 40]);
      setHapticFeedback(t.lobby.hapticSuccess);
    } else {
      setHapticFeedback(t.lobby.hapticUnsupported);
    }
  };

  // OTP handlers
  const handleOtpChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setOtpDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      return;
    }
    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < clean.length && index + i < 6; i++) next[index + i] = clean[i];
      setOtpDigits(next);
      otpRefs.current[Math.min(5, index + clean.length)]?.focus();
      return;
    }
    setOtpDigits((prev) => prev.map((d, i) => (i === index ? clean : d)));
    if (index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpVerify = () => {
    const res = verifyOtpChallenge(otpChallenge, otpDigits.join(''), effectiveNow);
    setOtpChallenge(res.nextState);
    if (res.ok) {
      setOtpMessage({ kind: 'ok', text: t.otp.successVerified });
      return;
    }
    const map = {
      INCOMPLETE: t.otp.errorIncomplete,
      INVALID: `${t.otp.errorInvalid} (${res.attemptsRemaining} ${t.otp.attemptsRemaining})`,
      EXPIRED: t.otp.errorExpired,
      LOCKED: t.otp.errorLocked
    };
    setOtpMessage({ kind: 'err', text: map[res.error!] });
  };

  const handleOtpResend = () => {
    const { result, nextState } = requestOtpResend(otpChallenge, effectiveNow, '482915');
    setOtpChallenge(nextState);
    if (result.ok) {
      setClockOffsetMs(0);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpMessage({ kind: 'info', text: `${t.otp.resendCode}: 482915` });
    } else {
      setOtpMessage({
        kind: 'err',
        text: `${t.otp.resendCooldown} ${otpResendSec} ${t.otp.secondsSuffix}`
      });
    }
  };

  const handleSmsStubTest = () => {
    const stub = new SmsOtpProviderStub();
    const res = stub.sendCode('+989120000000', Date.now());
    setOtpMessage({ kind: 'info', text: `${t.otp.smsUnavailableNotice} [${res.code}]` });
  };

  const handleResetOtp = () => {
    setClockOffsetMs(0);
    setOtpChallenge(createOtpChallenge(otpTarget, Date.now(), '482915'));
    setOtpDigits(['', '', '', '', '', '']);
    setOtpMessage(null);
  };

  // Avatar handlers
  const handleAvatarSave = (override?: AvatarLoadout) => {
    const payload = override ?? draftAvatar;
    const res = serverValidateAndEquipAvatar(payload);
    if (res.ok) {
      setEquippedAvatar(payload);
      setAvatarMsg({ kind: 'ok', text: t.avatar.savedToast });
    } else {
      setDraftAvatar(equippedAvatar);
      setAvatarMsg({ kind: 'err', text: `${t.avatar.lockedNotice} [${res.code}: ${res.rejectedItemId}]` });
    }
  };

  const avatarLayerLabel = (layer: AvatarLayer) => {
    const map: Record<AvatarLayer, string> = {
      frame: t.avatar.tabFrame,
      hairStyle: t.avatar.tabHair,
      hairColor: t.avatar.tabHairColor,
      eyeColor: t.avatar.tabEyes,
      mouth: t.avatar.tabMouth,
      hat: t.avatar.tabHat
    };
    return map[layer];
  };

  // Duel handlers
  const handleStartRound = () => {
    setDuelError(null);
    setLastSubmit(null);
    const out = startAuthoritativeDuelRound(economy, Date.now(), roundIdx);
    setEconomy(out.economy);
    if (!out.ok) {
      setDuelError(out.error === 'INSUFFICIENT_ENERGY' ? t.duel.insufficientEnergy : t.duel.dailyLimitReached);
      return;
    }
    setActiveDto(out.clientPayload!);
    setServerRecord(out.serverRecord!);
    setSelectedOpt(out.clientPayload!.options[0].id);
    setRoundIdx((i) => i + 1);
  };

  const handleDuelSubmit = (mode: 'honest' | 'expired' | 'replay' | 'tampered') => {
    if (!serverRecord) return;
    const serverNow =
      mode === 'expired' ? serverRecord.deadlineAtMs + 2500 : Date.now();
    const res = submitAuthoritativeAnswer(
      serverRecord,
      'player_1',
      mode === 'tampered' ? 'c' : selectedOpt,
      serverNow,
      mode === 'tampered' ? { clientClaimedScore: 9999, clientElapsedMs: 1 } : undefined
    );
    setLastSubmit(res);
    if (res.ok && res.scoreDelta > 0) {
      setScoreTotal((s) => s + res.scoreDelta);
      setEconomy((e) => ({ ...e, coins: e.coins + 25 }));
    }
  };

  const handleDailyReset = () => {
    setEconomy((e) => ({
      ...e,
      energy: e.maxEnergy,
      matchesUsedToday: 0,
      lastResetKey: getTehranDayKey(Date.now())
    }));
    setDuelError(null);
  };

  // Alert handlers
  const triggerAlert = (type: AlertEventType) => {
    const out = dispatchAlertEvent(
      type,
      { ...alertPrefs, muteAll },
      inActiveDuel,
      Date.now()
    );
    setLastDispatch(out);
    if (out.entry) {
      setInbox((prev) => [out.entry!, ...prev].slice(0, 12));
    }
  };

  const alertTypeLabel = (type: AlertEventType) => {
    const map: Record<AlertEventType, string> = {
      opponent_turn_completed: t.alerts.typeTurn,
      friend_invite: t.alerts.typeInvite,
      match_finished: t.alerts.typeFinish,
      daily_limit_reset: t.alerts.typeReset
    };
    return map[type];
  };

  return (
    <div className={`space-y-5 ${reducedMotion ? 'reduced-motion-sim' : ''}`}>
      {/* Controls Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              ['lobby', 'Lobby & Slots'],
              ['otp', '2FA / OTP'],
              ['avatar', 'Avatar Builder'],
              ['duel', 'Anti-Cheat Duel'],
              ['alerts', 'Alerts & DND']
            ] as [SimTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSimTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                simTab === id
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setLang('fa')}
              className={`px-2.5 py-1 font-medium rounded-md transition-colors whitespace-nowrap ${
                lang === 'fa'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              fa · RTL
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 font-medium rounded-md transition-colors whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              en · LTR
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSlots((s) => !s)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
              showSlots
                ? 'border-blue-600 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            data-slot overlay: {showSlots ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setReducedMotion((r) => !r)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
              reducedMotion
                ? 'border-amber-600 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            Reduced Motion: {reducedMotion ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Royal-Blue Patterned Outer Backdrop Container (Stitch Baseline) */}
      <div
        lang={lang}
        dir={dir}
        data-slot="lobby-shell"
        className="royal-backdrop rounded-2xl p-4 sm:p-6 lg:p-8 border border-blue-900/40"
      >
        {/* Top live attribute readout */}
        <div
          dir="ltr"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-blue-100/90"
        >
          <span>
            lang=&quot;{lang}&quot; · dir=&quot;{dir}&quot; · NEXT_PUBLIC_USE_MOCK=true
          </span>
          <span>prefers-reduced-motion: {reducedMotion ? 'reduce' : 'no-preference'}</span>
        </div>

        {/* LOBBY TAB */}
        {simTab === 'lobby' && (
          <div className="max-w-4xl mx-auto space-y-4">
            {/* Top Bar */}
            <div
              data-slot="lobby-topbar"
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <AvatarSvg loadout={equippedAvatar} size={52} />
                <div>
                  {slotBadge('lobby-topbar')}
                  <div className="text-base font-bold text-slate-900 dark:text-slate-50">
                    {t.lobby.brandTitle}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.lobby.playerName} · {t.lobby.cloudOffline}
                  </div>
                </div>
              </div>

              <div
                data-slot="lobby-currencies"
                className="flex flex-wrap items-center gap-5 text-sm tabular-nums"
              >
                {slotBadge('lobby-currencies')}
                <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-semibold">
                  <Coins className="w-4 h-4 text-amber-500" />
                  <span>{economy.coins}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    {t.lobby.coinsLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-semibold">
                  <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span dir="ltr">
                    {economy.energy}/{economy.maxEnergy}
                  </span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    {t.lobby.energyLabel}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span dir="ltr" className="font-semibold">
                    {economy.matchesUsedToday}/{economy.dailyLimit}
                  </span>{' '}
                  {t.lobby.dailyMatchesLabel}
                </div>
              </div>
            </div>

            {/* Guest warning banner */}
            <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
              <span>{t.lobby.guestWarning}</span>
              <button
                type="button"
                onClick={() => setSimTab('otp')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium whitespace-nowrap shrink-0 hover:bg-amber-700 transition-colors"
              >
                {t.otp.title}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Hero CTA card */}
              <div
                data-slot="lobby-hero-cta"
                className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-5"
              >
                <div>
                  {slotBadge('lobby-hero-cta')}
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                    {t.lobby.greeting}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    {t.duel.payloadNotice}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSimTab('duel');
                      if (!activeDto) handleStartRound();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {t.lobby.startDuel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimTab('avatar')}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {t.avatar.title}
                  </button>
                </div>
              </div>

              {/* Active Matches + Quick Audio/Haptic */}
              <div
                data-slot="lobby-active-turns"
                className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 space-y-4"
              >
                <div>
                  {slotBadge('lobby-active-turns')}
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {t.lobby.activeMatchesTitle}
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {t.lobby.yourTurn}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {t.lobby.roundProgress
                        .replace('{current}', '2')
                        .replace('{total}', '6')}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-400">
                      {t.lobby.opponentTurn}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {t.lobby.roundProgress
                        .replace('{current}', '4')
                        .replace('{total}', '6')}
                    </span>
                  </div>
                </div>

                {/* Audio & Haptic quick test */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSfxOn((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border transition-colors ${
                      sfxOn && !muteAll
                        ? 'border-blue-600 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {t.lobby.audioSfx}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMusicOn((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border transition-colors ${
                      musicOn && !muteAll
                        ? 'border-blue-600 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {t.lobby.audioMusic}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuteAll((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors ${
                      muteAll
                        ? 'border-red-600 text-red-700 dark:text-red-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {muteAll ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {t.lobby.audioMuteAll}
                  </button>
                  <button
                    type="button"
                    onClick={handleHapticTest}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    {t.lobby.hapticTest}
                  </button>
                </div>
                {hapticFeedback && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{hapticFeedback}</p>
                )}
              </div>
            </div>

            {/* Bottom Nav Slot */}
            <div
              data-slot="lobby-bottom-nav"
              className="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-around gap-3 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {slotBadge('lobby-bottom-nav')}
              <button type="button" onClick={() => setSimTab('duel')} className="hover:text-blue-700 dark:hover:text-blue-400">
                {t.lobby.categories}
              </button>
              <button type="button" onClick={() => setSimTab('avatar')} className="hover:text-blue-700 dark:hover:text-blue-400">
                {t.lobby.profile}
              </button>
              <button type="button" onClick={() => setSimTab('alerts')} className="hover:text-blue-700 dark:hover:text-blue-400">
                {t.lobby.inbox} ({inbox.length})
              </button>
              <button type="button" onClick={() => setSimTab('otp')} className="hover:text-blue-700 dark:hover:text-blue-400">
                {t.lobby.settings}
              </button>
            </div>
          </div>
        )}

        {/* 2FA / OTP TAB */}
        {simTab === 'otp' && (
          <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">{t.otp.title}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t.otp.subtitle}</p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
              <div>
                <span className="text-slate-500 dark:text-slate-400">{t.otp.channelEmail}: </span>
                <span dir="ltr" className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {otpTarget}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = otpTarget === 'player@example.com' ? 'security@domain.ir' : 'player@example.com';
                  setOtpTarget(next);
                  setOtpChallenge(createOtpChallenge(next, Date.now(), '482915'));
                  setClockOffsetMs(0);
                  setOtpDigits(['', '', '', '', '', '']);
                  setOtpMessage(null);
                }}
                className="text-blue-700 dark:text-blue-400 font-semibold hover:underline self-start sm:self-auto"
              >
                {t.otp.changeTarget}
              </button>
            </div>

            {/* 6-digit LTR input */}
            <div dir="ltr" className="flex items-center justify-center gap-2 sm:gap-3">
              {otpDigits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    otpRefs.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !digit && i > 0) otpRefs.current[i - 1]?.focus();
                  }}
                  aria-label={`Digit ${i + 1}`}
                  className="w-11 h-12 sm:w-12 sm:h-14 text-center text-xl font-mono font-bold tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                {t.otp.expiresIn}: <strong dir="ltr">{otpExpiresSec}</strong> {t.otp.secondsSuffix}
              </span>
              <span>
                Mock valid code: <strong dir="ltr" className="font-mono text-slate-900 dark:text-slate-100">482915</strong>
              </span>
            </div>

            {otpMessage && (
              <div
                className={`rounded-xl px-4 py-3 text-xs font-medium border ${
                  otpMessage.kind === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : otpMessage.kind === 'err'
                      ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                      : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                }`}
              >
                {otpMessage.text}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleOtpVerify}
                className="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {t.otp.verify}
              </button>
              <button
                type="button"
                onClick={handleOtpResend}
                className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {otpResendSec > 0
                  ? `${t.otp.resendCooldown} ${otpResendSec} ${t.otp.secondsSuffix}`
                  : t.otp.resendCode}
              </button>
            </div>

            {/* State Simulation Helpers */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setClockOffsetMs((o) => o + 125_000)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Fast-Forward +125s (Expire)
              </button>
              <button
                type="button"
                onClick={handleSmsStubTest}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.otp.channelSmsStub}
              </button>
              <button
                type="button"
                onClick={handleResetOtp}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
        )}

        {/* AVATAR BUILDER TAB */}
        {simTab === 'avatar' && (
          <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6">
            <div className="flex flex-col items-center gap-4">
              <AvatarSvg loadout={draftAvatar} size={172} />
              <div className="w-full space-y-2">
                <button
                  type="button"
                  onClick={() => handleAvatarSave()}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
                >
                  {t.avatar.saveEquip}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = randomizeOwnedAvatar();
                    setDraftAvatar(next);
                    setAvatarMsg(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Shuffle className="w-4 h-4" />
                  {t.avatar.randomize}
                </button>
                <button
                  type="button"
                  onClick={() => handleAvatarSave({ ...draftAvatar, hat: 'hat_crown' })}
                  className="w-full py-2 px-3 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  Test Forged Locked Equip
                </button>
              </div>
              {avatarMsg && (
                <div
                  className={`w-full rounded-xl p-3 text-xs font-medium border ${
                    avatarMsg.kind === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                  }`}
                >
                  {avatarMsg.text}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">{t.avatar.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.avatar.subtitle}</p>
              </div>

              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                {(['frame', 'hairStyle', 'hairColor', 'eyeColor', 'mouth', 'hat'] as AvatarLayer[]).map(
                  (layer) => (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => setAvatarTab(layer)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        avatarTab === layer
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {avatarLayerLabel(layer)}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {AVATAR_CATALOG.filter((item) => item.layer === avatarTab).map((item) => {
                  const selected = draftAvatar[avatarTab] === item.id;
                  const localizedName =
                    (t.avatar as Record<string, string>)[item.labelKey] ?? item.labelKey;
                  const isColor = avatarTab === 'frame' || avatarTab === 'hairColor' || avatarTab === 'eyeColor';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDraftAvatar((prev) => ({ ...prev, [avatarTab]: item.id }));
                        if (!item.owned) {
                          setAvatarMsg({ kind: 'err', text: t.avatar.lockedNotice });
                        } else {
                          setAvatarMsg(null);
                        }
                      }}
                      className={`p-3 rounded-xl border text-start transition-colors flex flex-col gap-2 ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        {isColor ? (
                          <span
                            className="w-6 h-6 rounded-full border border-black/15"
                            style={{ backgroundColor: item.value }}
                          />
                        ) : (
                          <Sparkles className="w-4 h-4 text-slate-500" />
                        )}
                        {!item.owned && <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {localizedName}
                      </div>
                      <div
                        className={`text-[11px] ${
                          item.owned
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.owned ? t.avatar.ownedLabel : t.avatar.lockedLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ANTI-CHEAT DUEL TAB */}
        {simTab === 'duel' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">{t.duel.title}</h2>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {t.duel.scoreLabel}: {scoreTotal}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums border-y border-slate-100 dark:border-slate-800 py-2.5">
                <span>
                  {t.lobby.energyLabel}: <strong dir="ltr">{economy.energy}/{economy.maxEnergy}</strong>
                </span>
                <span>
                  {t.lobby.dailyMatchesLabel}: <strong dir="ltr">{economy.matchesUsedToday}/{economy.dailyLimit}</strong>
                </span>
                <span>
                  {t.lobby.coinsLabel}: <strong>{economy.coins}</strong>
                </span>
              </div>

              {duelError && (
                <div className="rounded-xl p-3 text-xs border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200">
                  {duelError}
                </div>
              )}

              {!activeDto ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.duel.payloadNotice}</p>
                  <button
                    type="button"
                    onClick={handleStartRound}
                    className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
                  >
                    {t.duel.startRound}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                      {activeDto.questionId}
                    </span>
                    <span className={`font-semibold ${duelTimeLeftSec <= 4 ? 'text-red-600' : 'text-blue-700 dark:text-blue-400'}`}>
                      {t.duel.timeRemaining}: <span dir="ltr">{duelTimeLeftSec}s</span>
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                    {activeDto.text[lang]}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeDto.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedOpt(opt.id)}
                        className={`p-3 rounded-xl border text-start text-sm transition-colors ${
                          selectedOpt === opt.id
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label[lang]}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDuelSubmit('honest')}
                      className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                    >
                      {t.duel.submitHonest}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuelSubmit('expired')}
                      className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium"
                    >
                      {t.duel.submitExpired}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuelSubmit('replay')}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium"
                    >
                      {t.duel.submitReplay}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuelSubmit('tampered')}
                      className="px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium"
                    >
                      {t.duel.submitTampered}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleStartRound}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                >
                  {t.duel.startRound}
                </button>
                <button
                  type="button"
                  onClick={handleDailyReset}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                >
                  {t.duel.resetDaily}
                </button>
              </div>
            </div>

            {/* Raw Payload & Server Verdict Inspector */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
                <ShieldAlert className="w-4 h-4 text-blue-600" />
                <span>Client DTO &amp; Server Verdict</span>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Active Question JSON sent to browser (zero answer leakage):
                </div>
                <pre
                  dir="ltr"
                  className="text-[11px] font-mono bg-slate-950 text-sky-200 p-3 rounded-xl overflow-x-auto max-h-48"
                >
                  {activeDto ? JSON.stringify(activeDto, null, 2) : '// Start a round to inspect ClientQuestionDTO'}
                </pre>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Latest Server Response:
                </div>
                <pre
                  dir="ltr"
                  className="text-[11px] font-mono bg-slate-950 text-emerald-300 p-3 rounded-xl overflow-x-auto max-h-48"
                >
                  {lastSubmit ? JSON.stringify(lastSubmit, null, 2) : '// Submit an answer or simulate an attack'}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* ALERTS & DND TAB */}
        {simTab === 'alerts' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">{t.alerts.title}</h2>

              <div className="space-y-2.5 text-sm">
                <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                  <span className="text-slate-800 dark:text-slate-200">{t.lobby.dndDuringDuel}</span>
                  <input
                    type="checkbox"
                    checked={alertPrefs.dndDuringDuel}
                    onChange={(e) => setAlertPrefs((p) => ({ ...p, dndDuringDuel: e.target.checked }))}
                    className="w-4 h-4 accent-blue-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                  <span className="text-slate-800 dark:text-slate-200">In Active Duel Session</span>
                  <input
                    type="checkbox"
                    checked={inActiveDuel}
                    onChange={(e) => setInActiveDuel(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                </label>
                <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-2">
                  {(
                    [
                      ['opponent_turn_completed', t.alerts.prefTurn],
                      ['friend_invite', t.alerts.prefInvite],
                      ['match_finished', t.alerts.prefFinish],
                      ['daily_limit_reset', t.alerts.prefReset]
                    ] as [AlertEventType, string][]
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                      <span className="text-slate-600 dark:text-slate-300">{label}</span>
                      <input
                        type="checkbox"
                        checked={alertPrefs[key]}
                        onChange={(e) => setAlertPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                        className="w-4 h-4 accent-blue-700"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => triggerAlert('opponent_turn_completed')}
                  className="px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium"
                >
                  {t.alerts.typeTurn}
                </button>
                <button
                  type="button"
                  onClick={() => triggerAlert('friend_invite')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.alerts.typeInvite}
                </button>
                <button
                  type="button"
                  onClick={() => triggerAlert('match_finished')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.alerts.typeFinish}
                </button>
                <button
                  type="button"
                  onClick={() => triggerAlert('daily_limit_reset')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.alerts.typeReset}
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-50">
                  <Bell className="w-4 h-4 text-blue-600" />
                  <span>{t.lobby.inbox}</span>
                </div>
                {inbox.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInbox([])}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    {t.alerts.clearAll}
                  </button>
                )}
              </div>

              {lastDispatch && (
                <div
                  dir="ltr"
                  className="text-[11px] font-mono bg-slate-950 text-sky-200 p-3 rounded-xl overflow-x-auto"
                >
                  {JSON.stringify(
                    {
                      storedInInbox: lastDispatch.storedInInbox,
                      showedBanner: lastDispatch.showedBanner,
                      playedSound: lastDispatch.playedSound,
                      reason: lastDispatch.reason
                    },
                    null,
                    2
                  )}
                </div>
              )}

              {inbox.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  {t.alerts.empty}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inbox.map((entry) => (
                    <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {alertTypeLabel(entry.type)}
                        </div>
                        <div dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(entry.createdAtMs).toLocaleTimeString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setInbox((prev) =>
                            prev.map((x) => (x.id === entry.id ? { ...x, read: true } : x))
                          )
                        }
                        className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        {entry.read ? '✓' : t.alerts.markRead}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
