'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  GameApiError,
  randomizeOwnedAvatar,
  validateOwnedLoadout,
  type AvatarItem,
  type AlertPreferences,
  type AvatarLayer,
  type AvatarLoadout,
  type AnswerResultDTO,
  type ClientQuestionDTO,
  type GameApiClient,
  type LifelineType,
  type LocaleCode,
  type LobbySnapshot,
  type MatchDTO,
  type MatchResultDTO,
  type PlayerProfileDTO,
  type ThemeMode
} from '@trivia-duel/shared';
import en from '../../locales/en.json';
import { OtpCodeInput } from './BidiFields';
import type { AudioPreferences } from '../services/audio-controller';
import type { AudioController, HapticsService } from '../services/audio-controller';

export type GameTranslations = typeof en;
export type ScreenId = 'lobby' | 'categories' | 'duel' | 'result' | 'profile' | 'avatar' | 'settings'
  | 'leagues' | 'tournaments' | 'question-factory' | 'shop' | 'friends' | 'leaderboard';
export type NavigationTarget = ScreenId | 'more';

interface BaseProps {
  locale: LocaleCode;
  t: GameTranslations;
  onNavigate: (target: NavigationTarget) => void;
}

interface NavigationProps extends BaseProps {
  current: ScreenId;
}

export function GameBottomNavigation({ current, locale, t, onNavigate }: NavigationProps) {
  const items: Array<{ id: ScreenId | 'more'; label: string; icon: string }> = [
    { id: 'lobby', label: t.lobby.startDuel, icon: '⌂' },
    { id: 'categories', label: t.lobby.categories, icon: '♟' },
    { id: 'profile', label: t.lobby.profile, icon: '♙' },
    { id: 'settings', label: t.lobby.settings, icon: '⚙' },
    { id: 'more', label: t.lobby.more, icon: '☷' }
  ];
  return (
    <nav className="game-bottom-nav" data-slot="bottom-nav" aria-label={t.lobby.mainNavigation} dir={locale === 'fa' ? 'rtl' : 'ltr'}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={current === item.id ? 'page' : undefined}
          onClick={() => onNavigate(item.id)}
        >
          <span aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function BackButton({ label, onBack }: { label: string; onBack: () => void }) {
  return <button type="button" className="game-secondary" onClick={onBack} aria-label={label}>←</button>;
}

function ScreenHeader({ title, back, onBack, aside }: {
  title: string;
  back: string;
  onBack: () => void;
  aside?: ReactNode;
}) {
  return (
    <header className="game-screen__header">
      <div className="game-row" style={{ justifyContent: 'start' }}>
        <BackButton label={back} onBack={onBack} />
        <h1 className="game-title">{title}</h1>
      </div>
      {aside}
    </header>
  );
}

function CoinCounter({ coins }: { coins: number }) {
  return <span className="game-action-card tabular-bidi" dir="ltr">🪙 {coins.toLocaleString()}</span>;
}

function BottomNavInLobby({ locale, t, onNavigate }: BaseProps) {
  return (
    <nav className="lobby-card" data-slot="lobby-bottom-nav" aria-label={t.lobby.mainNavigation} style={bottomNavStyle} dir={locale === 'fa' ? 'rtl' : 'ltr'}>
      {/* STITCH_MERGE_SLOT: restyle the bottom navigation while preserving the Stitch slot contract. */}
      <div className="game-bottom-nav__inner">
        {([
          ['lobby', '⌂', t.lobby.startDuel],
          ['categories', '♟', t.lobby.categories],
          ['profile', '♙', t.lobby.profile],
          ['more', '☷', t.lobby.more]
        ] as Array<[NavigationTarget, string, string]>).map(([id, icon, label]) => (
          <button key={id} type="button" aria-current={id === 'lobby' ? 'page' : undefined} onClick={() => onNavigate(id)}>
            <span aria-hidden="true">{icon}</span><span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function LobbyScreen({
  locale, t, onNavigate, snapshot, status, onStart, onFriend, onPractice, onContinue, onAlert
}: BaseProps & {
  snapshot: LobbySnapshot;
  status: 'loading' | 'online' | 'offline';
  onStart: () => void;
  onFriend: () => void;
  onPractice: () => void;
  onContinue: (matchId: string) => void;
  onAlert: () => void;
}) {
  return (
    <main className="lobby-page stitch-backdrop">
      <div className="lobby-content lobby-grid" data-slot="lobby-shell">
        {/* STITCH_MERGE_SLOT: keep this semantic shell and all six required lobby data-slot containers. */}
        <section className="lobby-grid" aria-label={t.gameUi.lobby.aria} style={{ alignContent: 'start' }}>
          <header className="lobby-card" data-slot="lobby-topbar" data-stitch-screen="lobby" style={{ padding: '1.25rem' }}>
            {/* STITCH_MERGE_SLOT: profile summary, currencies, and lobby controls. */}
            <div className="game-row">
              <button type="button" className="profile-crest" aria-label={t.avatar.title} onClick={() => onNavigate('avatar')}>
                <span aria-hidden="true">♛</span><small>{snapshot.economy.level ?? 1}</small>
              </button>
              <div style={{ flex: 1 }}>
                <p className="lobby-muted" style={{ margin: 0 }}>{t.lobby.playerName}</p>
                <h1 style={{ marginBlock: '.3rem 0', fontSize: 'var(--stitch-size-title-lg)' }}>{t.lobby.greeting}</h1>
              </div>
              <button type="button" className="game-secondary" aria-label={t.lobby.settings} onClick={() => onNavigate('settings')}>⚙</button>
            </div>
            <div data-slot="lobby-currencies" className="lobby-currencies">
              {/* STITCH_MERGE_SLOT: preserve the currencies slot when applying Stitch currency chips. */}
              <span dir="ltr" className="tabular-bidi">🪙 {snapshot.economy.coins.toLocaleString(locale)}</span>
              <span dir="ltr" className="tabular-bidi">⚡ {snapshot.economy.energy}/{snapshot.economy.maxEnergy}</span>
            </div>
          </header>

          <section className="lobby-card lobby-hero" data-slot="lobby-hero-cta">
            {/* STITCH_MERGE_SLOT: hero artwork, blue-pattern backdrop, and primary CTA. */}
            <span>{t.lobby.dailyMatchesLabel}: <bdi dir="ltr" className="tabular-bidi">{snapshot.economy.matchesUsedToday}/{snapshot.economy.dailyLimit}</bdi></span>
            <h2>{t.lobby.startDuel}</h2>
            <button type="button" className="game-primary" onClick={onStart}>{t.lobby.startDuel} <span aria-hidden="true">←</span></button>
            <div className="game-grid-2">
              <button type="button" className="game-secondary" onClick={onFriend}>♟ {t.lobby.playFriend}</button>
              <button type="button" className="game-secondary" onClick={onPractice}>✦ {t.lobby.quickPractice}</button>
            </div>
          </section>

          <section className="lobby-card" data-slot="lobby-active-turns" style={{ padding: '1.25rem' }}>
            {/* STITCH_MERGE_SLOT: active-match cards and progress visualization. */}
            <div className="game-row">
              <h2 className="game-title">{t.lobby.activeMatchesTitle}</h2>
              <span className="lobby-muted">{snapshot.activeTurns.length}</span>
            </div>
            {snapshot.activeTurns.length === 0
              ? <p className="lobby-muted">{t.lobby.noActiveMatches}</p>
              : snapshot.activeTurns.map((turn) => (
                <button key={turn.id} type="button" className="active-turn-card" onClick={() => onContinue(turn.id)}>
                  <span className="avatar-token" aria-hidden="true">♛</span>
                  <span className="active-turn-copy">
                    <strong>{turn.opponentName || (turn.status === 'waiting' ? t.lobby.waitingForOpponent : t.lobby.opponentLabel)}</strong>
                    <span className="lobby-muted">{turn.status === 'waiting' ? t.gameUi.match.waiting : turn.needsPlayerAction ? t.lobby.yourTurn : t.lobby.opponentTurn}</span>
                  </span>
                  <span dir="ltr" className="tabular-bidi">{turn.roundNumber ?? 1}</span>
                </button>
              ))}
            <p className="lobby-muted">{status === 'online' ? t.lobby.cloudSynced : status === 'loading' ? '…' : t.lobby.cloudOffline}</p>
          </section>
          <section className="lobby-card lobby-secondary-modules" data-slot="lobby-modules">
            <h2 className="game-title">{t.lobby.moreWaysToPlay}</h2>
            <div className="module-strip">
              <button type="button" onClick={() => onNavigate('leagues')}>♛ {t.gameUi.drawer.leagues}</button>
              <button type="button" onClick={() => onNavigate('tournaments')}>🏆 {t.gameUi.drawer.tournaments}</button>
              <button type="button" onClick={() => onNavigate('shop')}>🛍 {t.gameUi.drawer.shop}</button>
              <button type="button" onClick={() => onNavigate('avatar')}>♙ {t.avatar.title}</button>
              <button type="button" onClick={() => onNavigate('settings')}>⚙ {t.lobby.settings}</button>
            </div>
          </section>
        </section>
        <BottomNavInLobby locale={locale} t={t} onNavigate={onNavigate} />
      </div>
      <button type="button" className="lobby-inbox" aria-label={t.lobby.inbox} onClick={onAlert}>✉</button>
    </main>
  );
}

interface CategoriesProps extends BaseProps {
  selected: string;
  onSelect: (id: string) => void;
  onConfirm: () => void;
  coins: number;
}

const categories = [
  { id: 'science', title: 'science', badge: 'free', icon: '⚗' },
  { id: 'history', title: 'history', badge: 'free', icon: '🏛' },
  { id: 'sports', title: 'sports', badge: 'paid', icon: '🏅' },
  { id: 'cinema', title: 'cinema', badge: 'free', icon: '🎬' },
  { id: 'literature', title: 'literature', badge: 'locked', icon: '🔒', locked: true },
  { id: 'general', title: 'general', badge: 'free', icon: '🌐' }
] as const;

export function CategoriesScreen({ locale, t, onNavigate, selected, onSelect, onConfirm, coins }: CategoriesProps) {
  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.gameUi.categories.title} back={t.gameUi.back} onBack={() => onNavigate('lobby')} aside={<CoinCounter coins={coins} />} />
      <section data-slot="category-instructions" className="game-row">
        <p className="game-muted">{t.gameUi.categories.prompt}</p>
        <span className="game-muted">{t.lobby.gridView}</span>
      </section>
      <section data-slot="category-grid" aria-label={t.lobby.categories} className="game-grid-2">
        {categories.map((category, index) => {
          const active = selected === category.id;
          const isLocked = category.badge === 'locked';
          return (
            <button
              key={category.id}
              type="button"
              data-slot={`category-slot-${index + 1}`}
              aria-pressed={active}
              aria-disabled={isLocked || undefined}
              disabled={isLocked}
              className={`category-card game-stack ${active ? 'game-selected' : 'game-panel'} ${isLocked ? 'game-locked' : ''}`}
              onClick={() => !isLocked && onSelect(category.id)}
            >
              <span className="game-row"><span className="category-emblem">{category.icon}</span><small>{t.gameUi.categories[category.badge]}</small></span>
              <span className="category-copy"><strong>{t.gameUi.categories[category.title]}</strong><small>{category.badge === 'paid' ? t.gameUi.categories.paid : category.badge === 'locked' ? t.gameUi.categories.locked : t.gameUi.categories.free}</small></span>
            </button>
          );
        })}
      </section>
      <section data-slot="category-fallback" className="game-panel">
        <span>{t.lobby.randomOrCustomCategory}</span>
      </section>
      <button type="button" data-slot="category-confirm" className="game-primary" onClick={onConfirm}>{t.gameUi.categories.confirmStart}</button>
      <GameBottomNavigation current="categories" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

interface DuelProps extends BaseProps {
  match: MatchDTO;
  answer?: AnswerResultDTO;
  selectedOptionId?: string;
  errorMessage?: string;
  onSelect: (optionId: string) => void;
  onSubmit: (selectedOptionId: string) => Promise<void>;
  onAdvance: () => Promise<void>;
  onTimeout: () => Promise<void>;
  onLifeline: (type: LifelineType) => Promise<void>;
  onReaction: (reaction: string) => Promise<void>;
}

export function DuelScreen({
  locale, t, onNavigate, match, answer, selectedOptionId, errorMessage, onSelect,
  onSubmit, onAdvance, onTimeout, onLifeline, onReaction
}: DuelProps) {
  const [now, setNow] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [pendingLifeline, setPendingLifeline] = useState<LifelineType>();
  const [reactionPending, setReactionPending] = useState(false);
  const timeoutSentFor = useRef('');
  const question = match.question;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (question && !answer && !match.answeredCurrentRound
      && now > question.deadlineAtMs + 1200 && timeoutSentFor.current !== question.roundId) {
      timeoutSentFor.current = question.roundId;
      void onTimeout();
    }
  }, [answer, match.answeredCurrentRound, now, onTimeout, question]);
  if (!question) {
    return (
      <main className="game-screen stitch-backdrop">
        <ScreenHeader title={t.lobby.waitingForOpponent} back={t.gameUi.back} onBack={() => onNavigate('lobby')} />
        <section className="game-panel game-stack" role="status" data-slot="match-waiting">
          <h2 className="game-title">{t.lobby.waitingForOpponent}</h2>
          <p>{t.gameUi.match.waiting}</p>
          {match.inviteCode && <p dir="ltr" className="tabular-bidi">{t.gameUi.match.inviteCode}: {match.inviteCode}</p>}
          <button type="button" className="game-secondary" onClick={() => void onAdvance()}>{t.lobby.continueMatch}</button>
        </section>
        <GameBottomNavigation current="duel" locale={locale} t={t} onNavigate={onNavigate} />
      </main>
    );
  }
  const remainingMs = question.deadlineAtMs - now;
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const isExpired = now > question.deadlineAtMs + 1200;
  const progress = Math.max(0, Math.min(100, (Math.max(0, remainingMs) / question.durationMs) * 100));
  const text = question.text[locale] ?? question.text.en ?? '';
  const options = question.options.map((option) => ({ ...option, text: option.label[locale] ?? option.label.en ?? '' }));

  const submit = async () => {
    if (!selectedOptionId || answer || submitting || isExpired || match.answeredCurrentRound) return;
    setSubmitting(true);
    try {
      await onSubmit(selectedOptionId);
    } finally {
      setSubmitting(false);
    }
  };
  const runLifeline = async (type: LifelineType) => {
    setPendingLifeline(type);
    try {
      await onLifeline(type);
    } finally {
      setPendingLifeline(undefined);
    }
  };
  const sendReaction = async (reaction: string) => {
    setReactionPending(true);
    try {
      await onReaction(reaction);
    } finally {
      setReactionPending(false);
    }
  };

  return (
    <main className="game-screen stitch-backdrop">
      <header className="game-screen__header" data-slot="duel-top-bar">
        <div className="game-row duel-score-row">
          <div data-slot="duel-player-self"><span>♙</span><div>{t.gameUi.result.you}<bdi dir="ltr" className="tabular-bidi">{match.playerScore}</bdi></div></div>
          <div data-slot="duel-round-indicator"><span>{t.gameUi.duel.round.replace('{current}', String(match.roundNumber)).replace('{total}', String(match.totalRounds))}</span><strong dir="ltr" className="tabular-bidi">{`00:${String(seconds).padStart(2, '0')}`}</strong></div>
          <div data-slot="duel-player-opponent"><div>{t.lobby.opponentLabel}<bdi dir="ltr" className="tabular-bidi">{match.opponentScore}</bdi></div><span>♙</span></div>
        </div>
        <div data-slot="duel-timer-bar" className="timer-track" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label={t.gameUi.duel.timeLeft}>
          <span style={{ width: `${progress}%` }} />
        </div>
      </header>
      <section data-slot="question-box" className="game-panel game-reading">
        <div className="game-row"><span>{t.gameUi.categories[question.categoryId as keyof GameTranslations['gameUi']['categories']] ?? t.gameUi.categories.general}</span><span dir="ltr" className="tabular-bidi">{t.gameUi.duel.questionOf.replace('{current}', String(match.roundNumber)).replace('{total}', String(match.totalRounds))}</span></div>
        <h2>{text}</h2>
      </section>
      <section data-slot="answer-options" aria-label={t.gameUi.duel.chooseAnswer} className="game-stack">
        {options.map((option, index) => {
          let state = '';
          if (answer?.revealedCorrectOptionId === option.id) state = 'game-answer--correct';
          else if (answer && selectedOptionId === option.id && !answer.isCorrect) state = 'game-answer--wrong';
          else if (selectedOptionId === option.id) state = 'game-selected';
          return (
            <button
              key={option.id}
              type="button"
              data-slot={`answer-option-${index + 1}`}
              data-state={answer ? state.includes('correct') ? 'correct' : state.includes('wrong') ? 'wrong' : 'default' : selectedOptionId === option.id ? 'selected' : 'default'}
              aria-pressed={selectedOptionId === option.id}
              disabled={Boolean(answer) || match.answeredCurrentRound || isExpired || match.disabledOptionIds?.includes(option.id)}
              className={`game-answer ${state}`}
              onClick={() => onSelect(option.id)}
            >
              <span className="game-row"><bdi dir="ltr" className="answer-index tabular-bidi">{index + 1}</bdi><span>{option.text}</span></span>
              {answer?.revealedCorrectOptionId === option.id && <span aria-label={t.gameUi.duel.correct}>✓</span>}
              {answer && selectedOptionId === option.id && !answer.isCorrect && <span aria-label={t.gameUi.duel.incorrect}>×</span>}
            </button>
          );
        })}
      </section>
      {answer && (
        <section className={`game-panel answer-reveal ${answer.isCorrect ? 'answer-reveal--correct' : 'answer-reveal--wrong'}`} data-slot="answer-reveal" aria-live="polite">
          <strong>{answer.isCorrect ? t.gameUi.duel.correct : t.gameUi.duel.incorrect}</strong>
          <p>{answer.explanation[locale] ?? answer.explanation.en}</p>
          <span>{t.gameUi.duel.revealed}</span>
        </section>
      )}
      {errorMessage && <p role="alert" className="game-error">{errorMessage}</p>}
      {!answer && isExpired && <p role="status" className="game-panel">{t.gameUi.duel.expired}</p>}
      {!answer && !match.answeredCurrentRound && (
        <button type="button" className="game-primary" disabled={!selectedOptionId || submitting || isExpired} onClick={() => void submit()}>
          {submitting ? t.gameUi.duel.submitting : t.gameUi.duel.submitAnswer}
        </button>
      )}
      <footer data-slot="lifeline-bar" className="game-grid-3">
        {([
          ['fifty', t.gameUi.duel.fifty],
          ['extra_time', t.gameUi.duel.extraTime],
          ['skip', t.gameUi.duel.skip]
        ] as Array<[LifelineType, string]>).map(([type, label]) => (
          <button key={type} className="game-secondary" type="button"
            disabled={Boolean(answer) || match.answeredCurrentRound || isExpired || Boolean(pendingLifeline) || match.usedLifelines?.includes(type)}
            aria-pressed={match.usedLifelines?.includes(type) ?? false}
            onClick={() => void runLifeline(type)}>{label}</button>
        ))}
      </footer>
      <section className="game-row" data-slot="duel-reactions" aria-label={t.gameUi.duel.reaction}>
        {['👍', '🔥', '👏', '😂'].map((reaction) => <button key={reaction} type="button" className="game-secondary" aria-label={reaction} disabled={reactionPending || match.status !== 'active'} onClick={() => void sendReaction(reaction)}>{reaction}</button>)}
      </section>
      {answer?.matchStatus === 'completed' && <button type="button" className="game-primary" onClick={() => void onAdvance()}>{t.gameUi.result.title}</button>}
      {answer && answer.matchStatus !== 'completed' && match.answeredCurrentRound && <p role="status" className="game-panel">{t.gameUi.match.waitingTurn}</p>}
      {!answer && match.answeredCurrentRound && <p role="status" className="game-panel">{t.gameUi.match.waitingTurn}</p>}
      {answer && answer.matchStatus !== 'completed' && !match.answeredCurrentRound && <button type="button" className="game-primary" onClick={() => void onAdvance()}>{t.gameUi.duel.nextRound}</button>}
      {answer && <GameBottomNavigation current="duel" locale={locale} t={t} onNavigate={onNavigate} />}
    </main>
  );
}

export function ResultScreen({ locale, t, onNavigate, result, onRematch }: BaseProps & {
  result: MatchResultDTO;
  onRematch: () => void;
}) {
  const winnerText = result.winner === 'player'
    ? t.gameUi.result.winner
    : result.winner === 'draw'
      ? t.gameUi.result.draw
      : t.gameUi.result.loser;
  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.gameUi.result.title} back={t.gameUi.back} onBack={() => onNavigate('lobby')} />
      <section className={`game-panel result-banner ${result.winner === 'player' ? 'answer-reveal--correct' : 'answer-reveal--wrong'}`} data-slot="outcome-banner">
        <span aria-hidden="true" className="result-trophy">🏆</span>
        <span>{t.duel.roundEnded}</span>
        <h2>{winnerText}</h2>
        <div className="game-row result-score"><span>{t.gameUi.result.you}</span><bdi dir="ltr" className="tabular-bidi">{result.playerScore}</bdi><span>{t.gameUi.result.opponent}</span><bdi dir="ltr" className="tabular-bidi">{result.opponentScore}</bdi></div>
      </section>
      <section className="game-grid-2" data-slot="reward-deltas">
        <div className="game-panel"><span>{t.gameUi.result.xp}</span><strong dir="ltr" className="tabular-bidi">+{result.xpDelta}</strong></div>
        <div className="game-panel"><span>{t.gameUi.result.coins}</span><strong dir="ltr" className="tabular-bidi">+{result.coinDelta}</strong></div>
      </section>
      <section data-slot="round-breakdown" className="game-panel game-stack">
        <h2 className="game-title">{t.gameUi.result.rounds}</h2>
        {result.rounds.map((round) => (
          <div className="game-row" key={round.roundNumber}>
            <span>{t.gameUi.duel.round.replace('{current}', String(round.roundNumber)).replace('{total}', String(result.rounds.length))}</span>
            <bdi dir="ltr" className="tabular-bidi">{round.playerScore} - {round.opponentScore}</bdi>
          </div>
        ))}
      </section>
      <section data-slot="result-actions" className="game-stack">
        <button type="button" className="game-primary" onClick={onRematch}>{t.gameUi.result.rematch}</button>
        <button type="button" className="game-secondary" onClick={() => onNavigate('lobby')}>{t.gameUi.result.returnLobby}</button>
        <div className="game-grid-2"><button type="button" className="game-secondary">{t.gameUi.result.share}</button><button type="button" className="game-secondary">{t.gameUi.result.report}</button></div>
      </section>
      <GameBottomNavigation current="result" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

export function ProfileScreen({ locale, t, onNavigate, profile }: BaseProps & { profile: PlayerProfileDTO }) {
  const metrics = [
    [t.gameUi.profile.wins, String(profile.wins)],
    [t.gameUi.profile.losses, String(profile.losses)],
    [t.gameUi.profile.winRate, `${profile.winRate}%`]
  ];
  const accuracy = [
    [t.gameUi.categories.science, profile.categoryAccuracy.science ?? 0],
    [t.gameUi.categories.history, profile.categoryAccuracy.history ?? 0],
    [t.gameUi.categories.sports, profile.categoryAccuracy.sports ?? 0],
    [t.gameUi.categories.cinema, profile.categoryAccuracy.cinema ?? 0],
    [t.gameUi.categories.literature, profile.categoryAccuracy.literature ?? 0],
    [t.gameUi.categories.general, profile.categoryAccuracy.general ?? 0]
  ] as const;
  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.gameUi.profile.title} back={t.gameUi.back} onBack={() => onNavigate('lobby')} aside={<button type="button" className="game-secondary" aria-label={t.gameUi.profile.edit} onClick={() => onNavigate('avatar')}>✎</button>} />
      <section className="game-panel game-stack" data-slot="profile-identity">
        <div className="game-row" style={{ justifyContent: 'start' }}><span className="profile-large-avatar">♙</span><div><h2 className="game-title">{t.gameUi.profile.guest}</h2><span className="game-muted">{t.gameUi.profile.guestId.replace('{id}', profile.playerId.slice(0, 8))}</span></div></div>
        <div data-slot="level-xp-bar" className="game-stack">
          <div className="game-row"><span>{t.gameUi.profile.level.replace('{level}', String(profile.level))}</span><span dir="ltr" className="tabular-bidi">{profile.xp % 1000} / 1000 {t.gameUi.profile.xp}</span></div>
          <div className="progress-track"><span style={{ width: `${profile.xp % 1000 / 10}%` }} /></div>
        </div>
      </section>
      <section data-slot="win-loss-stats" className="game-grid-3">
        {metrics.map(([label, value]) => <div key={label} className="game-panel stat-card"><strong dir="ltr" className="tabular-bidi">{value}</strong><span>{label}</span></div>)}
      </section>
      <section className="game-panel game-stack" data-slot="category-accuracy">
        <h2 className="game-title">{t.gameUi.profile.accuracy}</h2>
        {accuracy.map(([label, value]) => <div key={label} className="game-stack"><div className="game-row"><span>{label}</span><span dir="ltr" className="tabular-bidi">{value}%</span></div><div className="progress-track"><span style={{ width: `${value}%` }} /></div></div>)}
      </section>
      <section className="game-panel game-stack" data-slot="profile-menu-slots">
        <button type="button" className="game-secondary" onClick={() => onNavigate('categories')}>◷ {t.gameUi.profile.history}</button>
        <button type="button" className="game-secondary">✦ {t.gameUi.profile.achievements}</button>
        <button type="button" className="game-secondary" onClick={() => onNavigate('settings')}>⚙ {t.lobby.settings}</button>
      </section>
      <GameBottomNavigation current="profile" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

const layerOrder: AvatarLayer[] = ['hat', 'hairStyle', 'hairColor', 'eyeColor', 'mouth', 'frame'];
const avatarLabelKey: Record<string, keyof GameTranslations['avatar']> = {
  frame_royal: 'frameRoyal', frame_emerald: 'frameEmerald', frame_gold: 'frameGold',
  hair_short: 'hairShort', hair_wavy: 'hairWavy', hair_tall: 'hairTop',
  hcolor_obsidian: 'hcolorObsidian', hcolor_chestnut: 'hcolorChestnut', hcolor_silver: 'hcolorSilver',
  eye_espresso: 'eyeEspresso', eye_cobalt: 'eyeCobalt',
  mouth_smile: 'mouthSmile', mouth_calm: 'mouthCalm', mouth_excited: 'mouthExcited',
  hat_none: 'hatNone', hat_cap: 'hatCap', hat_crown: 'hatCrown'
};

function avatarItemLabel(id: string, t: GameTranslations): string {
  const key = avatarLabelKey[id];
  return key ? t.avatar[key] : id;
}

export function AvatarBuilderScreen({ locale, t, onNavigate, loadout, items, onChange, onLocked, onSave, error, saving }: BaseProps & {
  loadout: AvatarLoadout;
  items: AvatarItem[];
  onChange: (loadout: AvatarLoadout) => void;
  onLocked: (itemId: string) => void;
  onSave: () => void;
  error?: string;
  saving: boolean;
}) {
  const [layer, setLayer] = useState<AvatarLayer>('hat');
  const itemColor: Record<string, string> = {
    frame_royal: '#1e3a8a', frame_emerald: '#047857', frame_gold: '#f59e0b',
    hcolor_obsidian: '#1e293b', hcolor_chestnut: '#78350f', hcolor_silver: '#94a3b8',
    eye_espresso: '#451a03', eye_cobalt: '#1d4ed8'
  };
  const layerLabel: Record<AvatarLayer, string> = {
    frame: t.avatar.tabFrame, hairStyle: t.avatar.tabHair, hairColor: t.avatar.tabHairColor,
    eyeColor: t.avatar.tabEyes, mouth: t.avatar.tabMouth, hat: t.avatar.tabHat
  };
  const layerItems = items.filter((item) => item.layer === layer);
  const randomize = () => onChange(randomizeOwnedAvatar(Math.random, items));
  const choose = (itemId: string, owned: boolean) => {
    if (!owned) {
      onLocked(itemId);
      return;
    }
    const next = { ...loadout, [layer]: itemId };
    if (validateOwnedLoadout(next, items).ok) onChange(next);
  };

  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.avatar.title} back={t.gameUi.back} onBack={() => onNavigate('lobby')} aside={<CoinCounter coins={1250} />} />
      <section className="game-panel game-stack" data-slot="avatar-preview-stage" aria-label={t.gameUi.avatar.preview}>
        <div className="game-row"><span>{t.gameUi.avatar.preview}</span><span className={error ? 'avatar-badge avatar-badge--error' : 'avatar-badge'}>{error ? t.gameUi.avatar.unsaved : t.gameUi.avatar.equipped}</span></div>
        <div className="avatar-preview">
          <svg viewBox="0 0 120 120" role="img" aria-label={t.avatar.title}>
            <circle cx="60" cy="60" r="56" fill={itemColor[loadout.frame] ?? '#153b93'} />
            <path d="M24 114c4-20 18-30 36-30s32 10 36 30" fill="#38bdf8" />
            <circle cx="60" cy="62" r="24" fill="#fde68a" />
            <path d={loadout.hairStyle === 'hair_wavy' ? 'M36 58c0-20 10-28 24-28s27 12 23 30c-9-10-17-12-24-11-8 0-17 3-23 9z' : 'M36 58c0-16 11-26 24-26s24 10 24 26c-4-8-14-12-24-12s-20 4-24 12z'} fill={itemColor[loadout.hairColor] ?? '#1e293b'} />
            <circle cx="51" cy="62" r="3.2" fill={itemColor[loadout.eyeColor] ?? '#451a03'} />
            <circle cx="69" cy="62" r="3.2" fill={itemColor[loadout.eyeColor] ?? '#451a03'} />
            <path d={loadout.mouth === 'mouth_calm' ? 'M52 75h16' : 'M52 74c3 4 13 4 16 0'} fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
            {loadout.hat !== 'hat_none' && <path d="M40 38 46 22 60 30 74 22 80 38Z" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />}
          </svg>
        </div>
        <div className="game-grid-2">
          <button type="button" className="game-secondary" data-slot="action-avatar-randomize" onClick={randomize}>{t.avatar.randomize}</button>
          <button type="button" className="game-primary" data-slot="action-avatar-save" onClick={onSave} disabled={saving}>{saving ? '…' : t.avatar.saveEquip}</button>
        </div>
        {error && <p role="alert" className="game-error">{error}</p>}
      </section>
      <section className="game-stack" data-slot="avatar-layer-tabs" aria-label={t.gameUi.avatar.layer}>
        <h2 className="game-title">{t.gameUi.avatar.layer}</h2>
        <div className="avatar-tabs" role="tablist">
          {layerOrder.map((itemLayer) => <button key={itemLayer} role="tab" type="button" aria-selected={layer === itemLayer} className={layer === itemLayer ? 'game-selected' : 'game-secondary'} onClick={() => setLayer(itemLayer)}>{layerLabel[itemLayer]}</button>)}
        </div>
      </section>
      <section className="game-stack" data-slot="avatar-item-grid" aria-label={t.avatar.title}>
        <div className="avatar-items">
          {layerItems.map((item) => {
            const owned = item.owned;
            const equipped = loadout[layer] === item.id;
            return (
              <button
                type="button"
                key={item.id}
                data-item-id={item.id}
                data-status={equipped ? 'equipped' : owned ? 'owned' : 'locked'}
                aria-disabled={!owned}
                className={`avatar-item ${equipped ? 'game-selected' : 'game-panel'} ${!owned ? 'game-locked' : ''}`}
                onClick={() => choose(item.id, owned)}
              >
                <span aria-hidden="true">{item.layer === 'hat' ? '♛' : item.layer === 'frame' ? '◉' : item.layer === 'mouth' ? '☺' : '✦'}</span>
                <strong>{avatarItemLabel(item.id, t)}</strong>
                <small>{equipped ? t.gameUi.avatar.equipped : owned ? t.gameUi.avatar.owned : `${t.gameUi.avatar.locked}${item.cost ? ` · ${item.cost} 🪙` : ''}`}</small>
              </button>
            );
          })}
        </div>
      </section>
      <section data-slot="avatar-shop-link"><button type="button" className="game-secondary" onClick={() => onNavigate('more')}>{t.gameUi.avatar.shop}</button></section>
      <GameBottomNavigation current="avatar" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

interface SettingsProps extends BaseProps {
  theme: ThemeMode;
  onTheme: (theme: ThemeMode) => void;
  onLocale: (locale: LocaleCode) => void;
  client: GameApiClient;
  audioPrefs: AudioPreferences;
  onAudioPreference: (key: keyof AudioPreferences, value: boolean) => void;
  audio: AudioController;
  haptics: HapticsService;
  preferences: AlertPreferences;
  onPreference: (key: keyof AlertPreferences, value: boolean) => void;
}

function PreferenceSwitch({ label, value, onChange, slot }: { label: string; value: boolean; onChange: (value: boolean) => void; slot?: string }) {
  return (
    <button type="button" role="switch" aria-checked={value} data-slot={slot} className="game-secondary switch-row game-row" onClick={() => onChange(!value)}>
      <span>{label}</span><span className="switch-track" data-on={String(value)}><span className="switch-knob" /></span>
    </button>
  );
}

export function SettingsScreen({
  locale, t, onNavigate, theme, onTheme, onLocale, client,
  audioPrefs, onAudioPreference, audio, haptics, preferences, onPreference
}: SettingsProps) {
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState<{ id: string; expiresAtMs: number; resendAvailableAtMs: number }>();
  const [otp, setOtp] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const secondsLeft = challenge ? Math.max(0, Math.ceil((challenge.expiresAtMs - now) / 1000)) : 0;
  const resendSecondsLeft = challenge ? Math.max(0, Math.ceil((challenge.resendAvailableAtMs - now) / 1000)) : 0;
  const testAudio = async () => {
    if (audioPrefs.muteAll || !audioPrefs.sfx) {
      setFeedbackMessage(t.gameUi.settings.audioSuppressed);
      return;
    }
    try {
      const played = await audio.playTone('sfx', 660, 120);
      if (!played) {
        setFeedbackMessage(t.gameUi.settings.audioUnsupported);
        return;
      }
      if (audioPrefs.haptics) haptics.pulse(50);
      setFeedbackMessage(t.gameUi.settings.testDone);
    } catch {
      setFeedbackMessage(t.gameUi.settings.audioError);
    }
  };
  const testHaptics = () => {
    const supported = haptics.pulse(50);
    setFeedbackMessage(supported ? t.lobby.hapticSuccess : t.lobby.hapticUnsupported);
  };
  const sendEmail = async () => {
    setOtpMessage('');
    try {
      const sent = await client.sendEmailOtp(email);
      setChallenge({ id: sent.challengeId, expiresAtMs: sent.expiresAtMs, resendAvailableAtMs: sent.resendAvailableAtMs });
      setOtpMessage(sent.mockCode
        ? t.gameUi.settings.mockOtpCode.replace('{code}', sent.mockCode)
        : t.otp.channelEmail);
    } catch (error) {
      setOtpMessage(error instanceof GameApiError && error.code === 'ACCOUNT_CONFLICT'
        ? t.gameUi.settings.conflict
        : error instanceof GameApiError && error.code === 'COOLDOWN_ACTIVE'
          ? t.otp.resendCooldown
          : t.gameUi.settings.otpError);
    }
  };
  const verifyEmail = async () => {
    if (!challenge || !/^\d{6}$/.test(otp)) {
      setOtpMessage(t.gameUi.settings.otpIncomplete);
      return;
    }
    try {
      await client.linkEmail(challenge.id, email, otp);
      setOtpMessage(t.gameUi.settings.otpVerified);
    } catch (error) {
      setOtpMessage(error instanceof GameApiError && error.code === 'ACCOUNT_CONFLICT'
        ? t.gameUi.settings.conflict
        : error instanceof GameApiError && error.code === 'LOCKED'
          ? t.otp.errorLocked
          : error instanceof GameApiError && error.code === 'EXPIRED'
            ? t.otp.errorExpired
            : error instanceof GameApiError && error.code === 'INCOMPLETE'
              ? t.otp.errorIncomplete
              : t.gameUi.settings.otpError);
    }
  };
  const smsEnabled = false;

  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.gameUi.settings.title} back={t.gameUi.back} onBack={() => onNavigate('lobby')} />
      <section className="game-panel game-stack" data-slot="settings-language-theme">
        <h2 className="game-title">{t.gameUi.settings.languageTheme}</h2>
        <div className="game-grid-2">
          <button type="button" className={locale === 'fa' ? 'game-primary' : 'game-secondary'} onClick={() => onLocale('fa')}>فارسی</button>
          <button type="button" className={locale === 'en' ? 'game-primary' : 'game-secondary'} onClick={() => onLocale('en')}>English</button>
        </div>
        <div className="game-grid-3">
          {(['dark', 'light', 'system'] as const).map((mode) => <button key={mode} type="button" className={theme === mode ? 'game-primary' : 'game-secondary'} onClick={() => onTheme(mode)}>{mode === 'dark' ? t.lobby.themeDark : mode === 'light' ? t.lobby.themeLight : t.lobby.themeSystem}</button>)}
        </div>
      </section>
      <section className="game-panel game-stack" data-slot="settings-audio-haptics">
        <div className="game-row"><h2 className="game-title">{t.gameUi.settings.audioHaptics}</h2><button className="game-secondary" type="button" onClick={() => void testAudio()}>{t.gameUi.settings.audioTest}</button></div>
        <PreferenceSwitch label={t.lobby.audioSfx} value={audioPrefs.sfx} onChange={(value) => onAudioPreference('sfx', value)} slot="toggle-sfx" />
        <PreferenceSwitch label={t.lobby.audioMusic} value={audioPrefs.music} onChange={(value) => onAudioPreference('music', value)} slot="toggle-music" />
        <PreferenceSwitch label={t.lobby.audioMuteAll} value={audioPrefs.muteAll} onChange={(value) => { onAudioPreference('muteAll', value); onPreference('muteAll', value); }} slot="toggle-mute-all" />
        <PreferenceSwitch label={t.lobby.hapticsEnabled} value={audioPrefs.haptics} onChange={(value) => onAudioPreference('haptics', value)} slot="toggle-haptics" />
        <button type="button" className="game-secondary" onClick={testHaptics} disabled={!audioPrefs.haptics}>{t.lobby.hapticTest}</button>
        {feedbackMessage && <p role="status">{feedbackMessage}</p>}
      </section>
      <section className="game-panel game-stack" data-slot="settings-account-security">
        <h2 className="game-title">{t.gameUi.settings.accountSecurity}</h2>
        <div className="notice-warning"><strong>{t.gameUi.settings.guestWarning}</strong><span>{t.gameUi.settings.connectHint}</span></div>
        <label className="game-stack">
          <span>{t.gameUi.settings.email}</span>
          <input type="email" dir="ltr" className="settings-email" autoComplete="email" placeholder={t.gameUi.settings.emailPlaceholder} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button type="button" className="game-primary" disabled={!email.trim()} onClick={() => void sendEmail()}>{t.gameUi.settings.connectEmail}</button>
        <div className="game-row">
          <span>{t.gameUi.settings.mobile}</span>
          <button type="button" className="game-secondary" disabled={!smsEnabled} onClick={() => void client.sendSmsOtp('')}>{t.gameUi.settings.verifyMobile}</button>
        </div>
        {!smsEnabled && <p role="status" className="game-muted">{t.gameUi.settings.smsDisabled} {t.otp.channelSmsStub}</p>}
        {challenge && (
          <div className="otp-panel game-stack" data-slot="modal-verification-otp">
            <label htmlFor="settings-otp-input">{t.gameUi.settings.otpCode}</label>
            <OtpCodeInput id="settings-otp-input" value={otp} maxLength={6} pattern="[0-9]{6}" aria-label={t.gameUi.settings.otpCode} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} />
            <div className="game-row"><button type="button" className="game-secondary" disabled={resendSecondsLeft > 0} onClick={() => void sendEmail()}>{t.otp.resendCode}</button><span dir="ltr" className="tabular-bidi">{resendSecondsLeft > 0 ? `${t.otp.resendCooldown} ${resendSecondsLeft}s` : `${secondsLeft}s`}</span></div>
            <button type="button" className="game-primary" onClick={() => void verifyEmail()}>{t.gameUi.settings.verifyCode}</button>
          </div>
        )}
        {otpMessage && <p role="status" className="game-muted">{otpMessage}</p>}
      </section>
      <section className="game-panel game-stack" data-slot="settings-notifications">
        <h2 className="game-title">{t.gameUi.settings.notifications}</h2>
        <PreferenceSwitch label={t.gameUi.settings.turnAlerts} value={preferences.opponent_turn_completed} onChange={(value) => onPreference('opponent_turn_completed', value)} slot="notify-turn-alerts" />
        <PreferenceSwitch label={t.gameUi.settings.friendInvites} value={preferences.friend_invite} onChange={(value) => onPreference('friend_invite', value)} slot="notify-friend-invites" />
        <PreferenceSwitch label={t.gameUi.settings.dnd} value={preferences.dndDuringDuel} onChange={(value) => onPreference('dndDuringDuel', value)} slot="gameplay-dnd" />
      </section>
      <section className="game-panel game-stack" data-slot="settings-support-legal">
        <h2 className="game-title">{t.gameUi.settings.supportLegal}</h2>
        <button className="game-secondary" type="button">{t.gameUi.settings.support}</button>
        <button className="game-secondary" type="button">{t.gameUi.settings.privacy}</button>
        <button className="game-secondary" type="button">{t.gameUi.settings.terms}</button>
        <details><summary>{t.gameUi.settings.danger}</summary><button type="button" className="game-danger">{t.gameUi.settings.delete}</button></details>
      </section>
      <GameBottomNavigation current="settings" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

export function OverflowDrawer({ locale, t, onClose, onNavigate }: BaseProps & { onClose: () => void }) {
  const modules = [
    ['leagues', t.gameUi.drawer.leagues],
    ['tournaments', t.gameUi.drawer.tournaments],
    ['question-factory', t.gameUi.drawer.questionFactory],
    ['shop', t.gameUi.drawer.shop],
    ['friends', t.gameUi.drawer.friends],
    ['leaderboard', t.gameUi.drawer.leaderboard],
    ['profile', t.lobby.profile]
  ] as Array<[ScreenId, string]>;
  return (
    <div className="drawer-backdrop" role="presentation" onClick={onClose}>
      <section className="overflow-drawer" data-slot="overflow-drawer" role="dialog" aria-modal="true" aria-label={t.gameUi.drawer.title} dir={locale === 'fa' ? 'rtl' : 'ltr'} onClick={(event) => event.stopPropagation()}>
        <div className="drawer-grabber" />
        <header className="game-row"><div><h2 className="game-title">{t.gameUi.drawer.title}</h2><p className="game-muted">{t.gameUi.drawer.subtitle}</p></div><button type="button" className="game-secondary" onClick={onClose} aria-label={t.gameUi.back}>×</button></header>
        <div className="game-stack" data-slot="overflow-module-list">
          {modules.map(([id, label]) => <button type="button" key={id} data-slot={`overflow-${id}`} className="game-secondary game-row" onClick={() => { onClose(); onNavigate(id); }}>{label}<span aria-hidden="true">←</span></button>)}
          <div className="future-slot" data-slot="overflow-future-slot">{t.gameUi.drawer.future}</div>
        </div>
        <GameBottomNavigation current="lobby" locale={locale} t={t} onNavigate={onNavigate} />
      </section>
    </div>
  );
}

export function AvatarShopScreen({ locale, t, onNavigate, items, coins, onPurchase, pendingItemId, error }: BaseProps & {
  items: AvatarItem[];
  coins: number;
  onPurchase: (itemId: string) => void;
  pendingItemId?: string;
  error?: string;
}) {
  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={t.gameUi.drawer.shop} back={t.gameUi.back} onBack={() => onNavigate('avatar')} aside={<CoinCounter coins={coins} />} />
      {error && <p className="game-error" role="alert">{error}</p>}
      <section className="avatar-items" data-slot="avatar-shop-catalog">
        {items.map((item) => (
          <article className="game-panel avatar-item" key={item.id}>
            <span aria-hidden="true">{item.layer === 'hat' ? '♛' : item.layer === 'frame' ? '◉' : item.layer === 'mouth' ? '☺' : '✦'}</span>
            <strong>{avatarItemLabel(item.id, t)}</strong>
            {item.owned
              ? <small>{t.gameUi.avatar.owned}</small>
              : <button type="button" className="game-primary" disabled={pendingItemId === item.id || coins < (item.cost ?? 0)} onClick={() => onPurchase(item.id)}>
                {pendingItemId === item.id ? '…' : `${item.cost ?? 0} 🪙`}
              </button>}
          </article>
        ))}
      </section>
      <GameBottomNavigation current="shop" locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

export function ModuleScreen({ locale, t, view, onNavigate, onJoinMatch }: BaseProps & {
  view: Exclude<ScreenId, 'lobby' | 'categories' | 'duel' | 'result' | 'profile' | 'avatar' | 'settings' | 'shop'>;
  onJoinMatch: (inviteCode: string) => void;
}) {
  const [inviteCode, setInviteCode] = useState('');
  const titles: Record<typeof view, string> = {
    leagues: t.gameUi.drawer.leagues,
    tournaments: t.gameUi.drawer.tournaments,
    'question-factory': t.gameUi.drawer.questionFactory,
    friends: t.gameUi.drawer.friends,
    leaderboard: t.gameUi.drawer.leaderboard
  };
  return (
    <main className="game-screen stitch-backdrop">
      <ScreenHeader title={titles[view]} back={t.gameUi.back} onBack={() => onNavigate('lobby')} />
      <section className="game-panel game-stack" data-slot={`module-${view}`}>
        <h2 className="game-title">{titles[view]}</h2>
        <p className="game-muted">{t.gameUi.drawer.subtitle}</p>
        {view === 'friends' && (
          <div className="game-stack" data-slot="friend-join-room">
            <label htmlFor="friend-invite-code" className="game-muted">{t.gameUi.match.inviteCode}</label>
            <input id="friend-invite-code" className="settings-email" dir="ltr" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} />
            <button type="button" className="game-primary" disabled={!inviteCode.trim()} onClick={() => onJoinMatch(inviteCode.trim())}>{t.gameUi.match.joinInvite}</button>
          </div>
        )}
        {view !== 'friends' && <div className="future-slot">{t.gameUi.drawer.future}</div>}
      </section>
      <GameBottomNavigation current={view} locale={locale} t={t} onNavigate={onNavigate} />
    </main>
  );
}

export function InboxModal({ locale, t, items, onClose, onRead }: Pick<BaseProps, 'locale' | 't'> & {
  items: LobbySnapshot['inbox'];
  onClose: () => void;
  onRead: (id: string) => void;
}) {
  const alertLabel = (type: LobbySnapshot['inbox'][number]['type']) => ({
    opponent_turn_completed: t.alerts.typeTurn,
    friend_invite: t.alerts.typeInvite,
    match_finished: t.alerts.typeFinish,
    daily_limit_reset: t.alerts.typeReset
  })[type];
  return (
    <div className="drawer-backdrop" role="presentation" onClick={onClose}>
      <section className="overflow-drawer inbox-drawer" role="dialog" aria-modal="true" aria-label={t.alerts.title} dir={locale === 'fa' ? 'rtl' : 'ltr'} onClick={(event) => event.stopPropagation()}>
        <header className="game-row"><h2 className="game-title">{t.alerts.title}</h2><button type="button" className="game-secondary" aria-label={t.alerts.close} onClick={onClose}>×</button></header>
        {items.length === 0
          ? <p className="future-slot">{t.alerts.empty}</p>
          : <ul className="inbox-list">{items.map((item) => (
            <li key={item.id} className={item.read ? 'inbox-item inbox-item--read' : 'inbox-item'}>
              <button type="button" onClick={() => onRead(item.id)}>
                <span>{alertLabel(item.type)}</span>
                <time dir="ltr" className="tabular-bidi">{new Date(item.createdAtMs).toLocaleString(locale)}</time>
              </button>
            </li>
          ))}</ul>}
      </section>
    </div>
  );
}

const bottomNavStyle: CSSProperties = {
  position: 'fixed', insetInline: 'max(calc((100vw - 68rem) / 2), 1rem)',
  insetBlockEnd: 'max(.75rem, env(safe-area-inset-bottom))',
  display: 'block', zIndex: 8, padding: '.45rem'
};
