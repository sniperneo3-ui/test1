'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AVATAR_CATALOG,
  GameApiError,
  dispatchAlertEvent,
  validateOwnedLoadout,
  type AlertDTO,
  type AlertEventType,
  type AnswerResultDTO,
  type AvatarLoadout,
  type GameApiClient,
  type LocaleCode,
  type MatchDTO,
  type MatchMode,
  type PlayerProfileDTO
} from '@trivia-duel/shared';
import en from '../locales/en.json';
import fa from '../locales/fa.json';
import {
  AvatarBuilderScreen,
  AvatarShopScreen,
  CategoriesScreen,
  DuelScreen,
  InboxModal,
  LobbyScreen,
  ModuleScreen,
  OverflowDrawer,
  ProfileScreen,
  ResultScreen,
  SettingsScreen,
  type GameTranslations,
  type NavigationTarget,
  type ScreenId
} from '../src/components/GameScreens';
import { HttpGameApiClient, MockGameApiClient, startLobbyPolling } from '../src/lib/game-api-client';
import { APP_VIEWS, useGameState } from '../src/state/game-state';

const locales: Record<LocaleCode, GameTranslations> = { en, fa };
const fallbackAvatarItems = AVATAR_CATALOG.map((item) => ({ ...item }));

function randomKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function localizedError(error: unknown, t: GameTranslations): string {
  if (error instanceof GameApiError) {
    if (error.code === 'INSUFFICIENT_ENERGY') return t.duel.insufficientEnergy;
    if (error.code === 'DAILY_LIMIT_REACHED') return t.duel.dailyLimitReached;
    if (error.code === 'INSUFFICIENT_COINS') return t.gameUi.shop.insufficientCoins;
    if (error.code === 'ITEM_LOCKED') return t.gameUi.avatar.lockedError;
    if (error.code === 'EXPIRED_SUBMISSION') return t.gameUi.duel.expired;
    if (error.code === 'DUPLICATE_SUBMISSION') return t.gameUi.duel.duplicateSubmission;
    if (error.code === 'ACCOUNT_CONFLICT') return t.gameUi.settings.conflict;
    if (error.code === 'EXPIRED') return t.otp.errorExpired;
    if (error.code === 'INCOMPLETE') return t.otp.errorIncomplete;
    if (error.code === 'LOCKED') return t.otp.errorLocked;
    if (error.code === 'SMS_PROVIDER_NOT_CONFIGURED') return t.gameUi.settings.smsDisabled;
    return t.gameUi.settings.genericError;
  }
  return t.gameUi.settings.genericError;
}

function isAppView(value: string): value is (typeof APP_VIEWS)[number] {
  return (APP_VIEWS as readonly string[]).includes(value);
}

function getInitialProfile(playerId: string): PlayerProfileDTO {
  return {
    playerId,
    wins: 0,
    losses: 0,
    winRate: 0,
    xp: 0,
    level: 1,
    categoryAccuracy: {}
  };
}

export default function GamePage() {
  const { state, updateState, navigate: changeView, openModal, closeModal, audio, haptics } = useGameState();
  const [status, setStatus] = useState<'loading' | 'online' | 'offline'>('loading');
  const [profile, setProfile] = useState<PlayerProfileDTO>();
  const [toast, setToast] = useState('');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [purchasingItemId, setPurchasingItemId] = useState<string>();
  const [shopError, setShopError] = useState('');
  const t = locales[state.locale];
  const client: GameApiClient = useMemo(() => {
    const apiUrl = process.env.NEXT_PUBLIC_GAME_API_URL;
    return apiUrl
      ? new HttpGameApiClient(apiUrl, () => window.triviaDuelAuth?.getAccessToken())
      : new MockGameApiClient();
  }, []);
  const currentMatchRef = useRef(state.currentMatch);
  const appStateRef = useRef(state);
  const initialInboxLoaded = useRef(false);
  const mockStateRestored = useRef(false);
  currentMatchRef.current = state.currentMatch;
  appStateRef.current = state;
  const avatarItems = state.avatarItems.length ? state.avatarItems : fallbackAvatarItems;

  const setCurrentMatch = useCallback((match: MatchDTO, answer?: AnswerResultDTO) => {
    updateState((current) => {
      const previous = current.currentMatch;
      const newMatch = previous?.match.id !== match.id;
      const newRound = !newMatch && previous?.match.roundNumber !== match.roundNumber;
      const resetQuestion = newMatch || newRound;
      return {
        currentMatch: {
          match,
          answer: answer ?? (resetQuestion ? undefined : previous?.answer),
          questionState: answer ? 'revealed' : !resetQuestion && previous?.questionState === 'error' ? 'error' : 'idle',
          ...(!resetQuestion ? {
            selectedOptionId: previous?.selectedOptionId,
            errorCode: previous?.errorCode,
            errorMessage: previous?.errorMessage
          } : {})
        }
      };
    });
  }, [updateState]);

  const navigate = useCallback((target: NavigationTarget, matchId?: string) => {
    if (target === 'more') {
      openModal('overflow');
      return;
    }
    closeModal('overflow');
    if (target === 'categories') updateState({ pendingMatchMode: 'ranked' });
    changeView(target, { matchId: target === 'duel' ? matchId : undefined });
  }, [changeView, closeModal, openModal, updateState]);

  const syncLobby = useCallback((snapshot: { economy: typeof state.currencies; activeTurns: typeof state.activeMatches; inbox: AlertDTO[] }) => {
    const previousIds = new Set(appStateRef.current.inbox.map((item) => item.id));
    const incoming = snapshot.inbox.filter((item) => !previousIds.has(item.id));
    updateState((current) => ({
      currencies: { ...current.currencies, ...snapshot.economy },
      activeMatches: snapshot.activeTurns,
      inbox: snapshot.inbox
    }));
    if (initialInboxLoaded.current) {
      for (const notification of incoming) {
        const type = notification.type as AlertEventType;
        const outcome = dispatchAlertEvent(type, {
          ...appStateRef.current.alertPrefs,
          dndDuringDuel: appStateRef.current.dndMode,
          muteAll: appStateRef.current.audioPrefs.muteAll,
          sfxEnabled: appStateRef.current.audioPrefs.sfx
        }, appStateRef.current.currentMatch?.match.status === 'active');
        if (outcome.showedBanner) {
          setToast(t.alerts[type === 'friend_invite' ? 'typeInvite'
            : type === 'match_finished' ? 'typeFinish'
              : type === 'daily_limit_reset' ? 'typeReset' : 'typeTurn']);
        }
        if (outcome.playedSound) void audio.playTone('sfx').catch(() => setToast(t.gameUi.settings.audioError));
      }
    }
    initialInboxLoaded.current = true;
  }, [audio, t, updateState]);

  const refreshLobby = useCallback(async () => {
    const result = await client.getLobby();
    if (result.snapshot) syncLobby(result.snapshot);
  }, [client, syncLobby]);

  const refreshProfile = useCallback(async () => {
    const next = await client.getProfile();
    setProfile(next);
    updateState((current) => ({
      currencies: { ...current.currencies, xp: next.xp, level: next.level }
    }));
  }, [client, updateState]);

  const refreshAvatar = useCallback(async () => {
    const avatar = await client.getAvatarState();
    updateState({
      avatarItems: avatar.items,
      equippedAvatar: avatar.equipped,
      draftAvatar: avatar.equipped
    });
  }, [client, updateState]);

  useEffect(() => {
    if (!state.hydrated) return;
    if (client instanceof MockGameApiClient && !mockStateRestored.current) {
      client.restoreLobby({ economy: state.currencies, inbox: state.inbox });
      if (state.currentMatch) client.restoreMatch(state.currentMatch.match);
      mockStateRestored.current = true;
    }
    let active = true;
    const loadInitial = async () => {
      try {
        await Promise.all([refreshProfile(), refreshAvatar()]);
      } catch (error) {
        if (active) setToast(localizedError(error, t));
      }
    };
    void loadInitial();
    const stopPolling = startLobbyPolling(client, (snapshot) => {
      syncLobby(snapshot);
      setStatus(client instanceof HttpGameApiClient ? 'online' : 'offline');
    }, (error) => {
      setStatus('offline');
      setToast(localizedError(error, t));
    });
    return () => {
      active = false;
      stopPolling();
    };
  }, [client, refreshAvatar, refreshProfile, state.hydrated, state.currentMatch?.match.id, syncLobby, t]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const requestedView = url.searchParams.get('view');
    const requestedMatchId = url.searchParams.get('matchId') ?? undefined;
    if (state.hydrated && requestedView && isAppView(requestedView)
      && (requestedView === 'duel' || requestedView === 'result') && requestedMatchId
      && state.currentMatch?.match.id !== requestedMatchId) {
      if (client instanceof MockGameApiClient && state.currentMatch) {
        client.restoreMatch(state.currentMatch.match);
        if (state.currentMatch.match.id !== requestedMatchId) return;
      }
      void client.getMatch(requestedMatchId).then((match) => {
        setCurrentMatch(match);
        if (requestedView === 'result' && match.status !== 'completed') {
          changeView('duel', { matchId: match.id, replace: true });
        } else if (requestedView === 'duel' && match.status === 'completed') {
          changeView('result', { matchId: match.id, replace: true });
        }
      }).catch((error: unknown) => setToast(localizedError(error, t)));
    }
  }, [changeView, client, setCurrentMatch, state.currentMatch, state.hydrated, t]);

  useEffect(() => {
    const matchId = state.currentMatch?.match.id;
    if (!state.hydrated || !matchId || !['active', 'waiting'].includes(state.currentMatch?.match.status ?? '')) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void client.getMatch(matchId).then((match) => {
        const previous = currentMatchRef.current?.match;
        if (!previous || previous.id !== match.id) return;
        const changed = previous.status !== match.status
          || previous.roundNumber !== match.roundNumber
          || previous.answeredCurrentRound !== match.answeredCurrentRound
          || previous.playerScore !== match.playerScore
          || previous.opponentScore !== match.opponentScore;
        if (changed) {
          const currentAnswer = currentMatchRef.current?.answer;
          setCurrentMatch(match, match.status === 'completed' ? undefined : currentAnswer);
        }
        if (match.status === 'completed') {
          if (previous.status !== 'completed') {
            void refreshLobby();
            void refreshProfile();
          }
          if (appStateRef.current.view !== 'result') changeView('result', { matchId });
        }
      }).catch((error: unknown) => setToast(localizedError(error, t)));
    }, 3000);
    return () => window.clearInterval(timer);
  }, [changeView, client, refreshLobby, refreshProfile, setCurrentMatch, state.currentMatch?.match.id, state.currentMatch?.match.status, state.hydrated, t]);

  const createNewMatch = async (mode: MatchMode, categoryId = state.draftCategoryId) => {
    try {
      updateState({ pendingMatchMode: mode, draftCategoryId: categoryId });
      const match = await client.createMatch({ mode, categoryId }, randomKey());
      setCurrentMatch(match);
      setToast('');
      if (client instanceof MockGameApiClient) {
        try {
          await refreshLobby();
        } catch (error) {
          setToast(localizedError(error, t));
        }
        changeView('duel', { matchId: match.id });
      } else {
        changeView('duel', { matchId: match.id });
        void refreshLobby().catch((error: unknown) => setToast(localizedError(error, t)));
      }
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const continueMatch = async (matchId: string) => {
    try {
      const match = await client.getMatch(matchId);
      setCurrentMatch(match);
      changeView(match.status === 'completed' ? 'result' : 'duel', { matchId });
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const submitAnswer = async (selectedOptionId: string) => {
    const current = currentMatchRef.current;
    if (!current) return;
    updateState({ currentMatch: { ...current, selectedOptionId, questionState: 'submitting', errorCode: undefined, errorMessage: undefined } });
    try {
      const question = current.match.question;
      if (!question) throw new GameApiError('INVALID', t.gameUi.match.waiting, 409);
      const answer = await client.submitMatchAnswer(current.match.id, {
        roundId: question.roundId,
        questionId: question.questionId,
        selectedOptionId
      });
      const match: MatchDTO = {
        ...current.match,
        playerScore: answer.playerScore ?? current.match.playerScore + answer.scoreDelta,
        opponentScore: answer.opponentScore ?? current.match.opponentScore,
        answeredCurrentRound: answer.matchStatus === 'active' && !answer.nextQuestion,
        ...(answer.matchStatus === 'completed' ? { status: 'completed', result: answer.result } : {})
      };
      updateState({ currentMatch: { match, answer, selectedOptionId, questionState: 'revealed' } });
      if (answer.matchStatus === 'completed') {
        void refreshLobby();
        void refreshProfile();
      }
    } catch (error) {
      const code = error instanceof GameApiError ? error.code : undefined;
      updateState({
        currentMatch: {
          ...current,
          selectedOptionId,
          questionState: 'error',
          errorCode: code,
          errorMessage: localizedError(error, t)
        }
      });
      setToast(localizedError(error, t));
      if (code === 'EXPIRED_SUBMISSION' || code === 'DUPLICATE_SUBMISSION') {
        void client.getMatch(current.match.id).then((match) => setCurrentMatch(match)).catch((syncError: unknown) => setToast(localizedError(syncError, t)));
      }
    }
  };

  const advanceMatch = async () => {
    const current = currentMatchRef.current;
    if (!current) return;
    if (current.answer?.result) {
      const match = { ...current.match, status: 'completed' as const, result: current.answer.result };
      updateState({ currentMatch: { ...current, match } });
      changeView('result', { matchId: match.id });
      return;
    }
    try {
      const fresh = current.answer?.nextQuestion
        ? { ...current.match, roundNumber: current.answer.nextQuestion.roundNumber ?? current.match.roundNumber + 1, question: current.answer.nextQuestion, answeredCurrentRound: false, usedLifelines: [], disabledOptionIds: [] }
        : await client.getMatch(current.match.id);
      if (fresh.status === 'completed') {
        setCurrentMatch(fresh);
        void refreshLobby();
        void refreshProfile();
        changeView('result', { matchId: fresh.id });
      } else {
        setCurrentMatch(fresh, undefined);
      }
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const timeoutMatch = async () => {
    const matchId = currentMatchRef.current?.match.id;
    if (!matchId) return;
    try {
      const fresh = await client.getMatch(matchId);
      setCurrentMatch(fresh);
      if (fresh.status === 'completed') {
        void refreshLobby();
        void refreshProfile();
        changeView('result', { matchId });
      }
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const applyLifeline = async (type: 'fifty' | 'extra_time' | 'skip') => {
    const current = currentMatchRef.current;
    const roundId = current?.match.question?.roundId;
    if (!current || !roundId) return;
    try {
      const response = await client.useLifeline(current.match.id, { type, roundId }, randomKey());
      if (type === 'skip') {
        const fresh = await client.getMatch(current.match.id);
        setCurrentMatch(fresh);
        if (fresh.status === 'completed') {
          void refreshLobby();
          void refreshProfile();
          changeView('result', { matchId: fresh.id });
        }
        return;
      }
      updateState({
        currentMatch: {
          ...current,
          match: {
            ...current.match,
            question: response.question ?? current.match.question,
            disabledOptionIds: response.disabledOptionIds ?? current.match.disabledOptionIds,
            usedLifelines: response.usedLifelines ?? [...(current.match.usedLifelines ?? []), type]
          },
          selectedOptionId: response.disabledOptionIds?.includes(current.selectedOptionId ?? '')
            ? undefined
            : current.selectedOptionId
        }
      });
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const sendReaction = async (reaction: string) => {
    const matchId = currentMatchRef.current?.match.id;
    if (!matchId) return;
    try {
      const response = await client.sendReaction(matchId, reaction, randomKey());
      if (response.accepted) setToast(t.gameUi.duel.reactionSent);
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const saveAvatar = async () => {
    const ownership = validateOwnedLoadout(state.draftAvatar, avatarItems);
    if (!ownership.ok) {
      setToast(t.gameUi.avatar.lockedError);
      navigate('shop');
      return;
    }
    setSavingAvatar(true);
    try {
      await client.saveAvatar(state.draftAvatar);
      updateState({ equippedAvatar: state.draftAvatar });
      setToast(t.avatar.savedToast);
    } catch (error) {
      setToast(localizedError(error, t));
      if (error instanceof GameApiError && error.code === 'ITEM_LOCKED') navigate('shop');
    } finally {
      setSavingAvatar(false);
    }
  };

  const purchaseAvatar = async (itemId: string) => {
    setPurchasingItemId(itemId);
    setShopError('');
    try {
      const purchase = await client.purchaseAvatarItem(itemId, randomKey());
      updateState((current) => ({ currencies: { ...current.currencies, coins: purchase.coins } }));
      await refreshAvatar();
      setToast(t.gameUi.shop.purchaseSuccess);
    } catch (error) {
      setShopError(localizedError(error, t));
    } finally {
      setPurchasingItemId(undefined);
    }
  };

  const joinInvite = async (inviteCode: string) => {
    try {
      const match = await client.joinMatch(inviteCode, randomKey());
      setCurrentMatch(match);
      changeView('duel', { matchId: match.id });
    } catch (error) {
      setToast(localizedError(error, t));
    }
  };

  const updatePreference = (key: keyof typeof state.alertPrefs, value: boolean) => {
    updateState((current) => ({
      alertPrefs: { ...current.alertPrefs, [key]: value },
      ...(key === 'dndDuringDuel' ? { dndMode: value } : {}),
      ...(key === 'muteAll' ? { audioPrefs: { ...current.audioPrefs, muteAll: value } } : {})
    }));
  };

  const updateAudioPreference = (key: keyof typeof state.audioPrefs, value: boolean) => {
    updateState((current) => ({
      audioPrefs: { ...current.audioPrefs, [key]: value },
      alertPrefs: key === 'muteAll'
        ? { ...current.alertPrefs, muteAll: value }
        : key === 'sfx'
          ? { ...current.alertPrefs, sfxEnabled: value }
          : current.alertPrefs
    }));
  };

  const markInboxRead = (id: string) => {
    updateState((current) => ({
      inbox: current.inbox.map((item) => item.id === id ? { ...item, read: true } : item)
    }));
  };

  const screenNavigate = (target: NavigationTarget) => navigate(target);
  const currentMatch = state.currentMatch;
  const defaultProfile = profile ?? getInitialProfile(state.session.guestId || 'guest');
  let screenContent: ReactNode;
  switch (state.view as ScreenId) {
    case 'lobby':
      screenContent = <LobbyScreen
        locale={state.locale} t={t} onNavigate={screenNavigate}
        snapshot={{ economy: state.currencies, activeTurns: state.activeMatches, inbox: state.inbox }}
        status={status}
        onStart={() => { updateState({ pendingMatchMode: 'ranked' }); changeView('categories'); }}
        onFriend={() => void createNewMatch('friend')}
        onPractice={() => void createNewMatch('practice')}
        onContinue={(matchId) => void continueMatch(matchId)}
        onAlert={() => openModal('inbox')}
      />;
      break;
    case 'categories':
      screenContent = <CategoriesScreen locale={state.locale} t={t} onNavigate={screenNavigate}
        selected={state.draftCategoryId} onSelect={(draftCategoryId) => updateState({ draftCategoryId })}
        onConfirm={() => void createNewMatch(state.pendingMatchMode)} coins={state.currencies.coins} />;
      break;
    case 'duel':
      screenContent = currentMatch
        ? <DuelScreen locale={state.locale} t={t} onNavigate={screenNavigate} match={currentMatch.match}
          answer={currentMatch.answer} selectedOptionId={currentMatch.selectedOptionId}
          errorMessage={currentMatch.errorMessage}
          onSelect={(selectedOptionId) => updateState((current) => current.currentMatch
            ? { currentMatch: { ...current.currentMatch, selectedOptionId, questionState: 'idle' } }
            : {})}
          onSubmit={submitAnswer} onAdvance={advanceMatch} onTimeout={timeoutMatch}
          onLifeline={applyLifeline} onReaction={sendReaction} />
        : <main className="game-screen stitch-backdrop" role="status">{t.lobby.loadingMatch}</main>;
      break;
    case 'result': {
      const result = currentMatch?.match.result ?? currentMatch?.answer?.result;
      screenContent = result
        ? <ResultScreen locale={state.locale} t={t} onNavigate={screenNavigate} result={result}
          onRematch={() => void createNewMatch(currentMatch?.match.mode ?? 'ranked', currentMatch?.match.categoryId)} />
        : <main className="game-screen stitch-backdrop" role="status">{t.gameUi.result.loading}</main>;
      break;
    }
    case 'profile':
      screenContent = <ProfileScreen locale={state.locale} t={t} onNavigate={screenNavigate} profile={defaultProfile} />;
      break;
    case 'avatar':
      screenContent = <AvatarBuilderScreen locale={state.locale} t={t} onNavigate={screenNavigate}
        loadout={state.draftAvatar} items={avatarItems}
        onChange={(draftAvatar) => updateState({ draftAvatar })}
        onLocked={() => { setToast(t.gameUi.avatar.lockedError); navigate('shop'); }}
        onSave={() => void saveAvatar()} error="" saving={savingAvatar} />;
      break;
    case 'settings':
      screenContent = <SettingsScreen locale={state.locale} t={t} onNavigate={screenNavigate}
        theme={state.theme} onTheme={(theme) => updateState({ theme })}
        onLocale={(locale) => updateState({ locale })} client={client}
        audioPrefs={state.audioPrefs} onAudioPreference={updateAudioPreference} audio={audio} haptics={haptics}
        preferences={state.alertPrefs} onPreference={updatePreference} />;
      break;
    case 'shop':
      screenContent = <AvatarShopScreen locale={state.locale} t={t} onNavigate={screenNavigate}
        items={avatarItems} coins={state.currencies.coins} onPurchase={(itemId) => void purchaseAvatar(itemId)}
        pendingItemId={purchasingItemId} error={shopError} />;
      break;
    default:
      screenContent = isAppView(state.view) && state.view !== 'lobby' && state.view !== 'categories'
        && state.view !== 'duel' && state.view !== 'result' && state.view !== 'profile'
        && state.view !== 'avatar' && state.view !== 'settings' && state.view !== 'shop'
        ? <ModuleScreen locale={state.locale} t={t} onNavigate={screenNavigate} view={state.view} onJoinMatch={(inviteCode) => void joinInvite(inviteCode)} />
        : <LobbyScreen locale={state.locale} t={t} onNavigate={screenNavigate}
          snapshot={{ economy: state.currencies, activeTurns: state.activeMatches, inbox: state.inbox }}
          status={status} onStart={() => changeView('categories')} onFriend={() => void createNewMatch('friend')}
          onPractice={() => void createNewMatch('practice')} onContinue={(id) => void continueMatch(id)}
          onAlert={() => openModal('inbox')} />;
  }

  return (
    <>
      {screenContent}
      {state.uiModals.includes('overflow') && <OverflowDrawer locale={state.locale} t={t}
        onClose={() => closeModal('overflow')} onNavigate={screenNavigate} />}
      {state.uiModals.includes('inbox') && <InboxModal locale={state.locale} t={t} items={state.inbox}
        onClose={() => closeModal('inbox')} onRead={markInboxRead} />}
      {toast && <button type="button" className="game-toast" role="status" onClick={() => setToast('')}>{toast}</button>}
      {state.persistenceError && <p className="game-error" role="alert">{t.gameUi.settings.persistenceError}</p>}
    </>
  );
}
