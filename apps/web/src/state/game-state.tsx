'use client';

import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  DEFAULT_LOADOUT,
  getLocaleDir,
  type AnswerResultDTO,
  type AlertDTO,
  type AlertPreferences,
  type EconomyDTO,
  type LocaleCode,
  type MatchDTO,
  type MatchMode,
  type AvatarItem,
  type ThemeMode,
  type LobbySnapshot,
  type AvatarLoadout
} from '@trivia-duel/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { AudioController, HapticsService, type AudioPreferences } from '../services/audio-controller';

export const APP_VIEWS = [
  'lobby', 'categories', 'duel', 'result', 'profile', 'avatar', 'settings',
  'leagues', 'tournaments', 'question-factory', 'shop', 'friends', 'leaderboard'
] as const;
export type AppView = (typeof APP_VIEWS)[number];

export interface CurrentMatchState {
  match: MatchDTO;
  answer?: AnswerResultDTO;
  questionState: 'idle' | 'submitting' | 'revealed' | 'error';
  errorCode?: string;
  errorMessage?: string;
  selectedOptionId?: string;
}

export interface AppState {
  session: { guestId: string; authenticated: boolean };
  locale: LocaleCode;
  theme: ThemeMode;
  audioPrefs: AudioPreferences;
  alertPrefs: AlertPreferences;
  dndMode: boolean;
  currencies: EconomyDTO;
  activeMatches: LobbySnapshot['activeTurns'];
  currentMatch?: CurrentMatchState;
  draftAvatar: AvatarLoadout;
  equippedAvatar: AvatarLoadout;
  avatarItems: AvatarItem[];
  pendingMatchMode: MatchMode;
  draftCategoryId: string;
  inbox: AlertDTO[];
  notifications: AlertDTO[];
  uiModals: string[];
  view: AppView;
  matchId?: string;
  hydrated: boolean;
  persistenceError?: string;
}

interface GameStateContextValue {
  state: AppState;
  updateState: (update: Partial<AppState> | ((current: AppState) => Partial<AppState>)) => void;
  navigate: (view: AppView, params?: { matchId?: string; replace?: boolean }) => void;
  goBack: () => void;
  openModal: (name: string) => void;
  closeModal: (name?: string) => void;
  pushNotification: (notification: AlertDTO) => void;
  audio: AudioController;
  haptics: HapticsService;
}

declare global {
  interface Window {
    triviaDuelAuth?: { getAccessToken(): string | undefined };
  }
}

const initialCurrencies: EconomyDTO = {
  coins: 1250,
  energy: 5,
  maxEnergy: 5,
  xp: 0,
  level: 1,
  matchesUsedToday: 0,
  dailyLimit: 5
};

const initialState: AppState = {
  session: { guestId: '', authenticated: false },
  locale: 'en',
  theme: 'system',
  audioPrefs: { sfx: true, music: true, muteAll: false, haptics: true },
  alertPrefs: {
    opponent_turn_completed: true,
    friend_invite: true,
    match_finished: true,
    daily_limit_reset: true,
    dndDuringDuel: true,
    muteAll: false,
    sfxEnabled: true
  },
  dndMode: true,
  currencies: initialCurrencies,
  activeMatches: [],
  draftAvatar: { ...DEFAULT_LOADOUT },
  equippedAvatar: { ...DEFAULT_LOADOUT },
  avatarItems: [],
  pendingMatchMode: 'ranked',
  draftCategoryId: 'science',
  inbox: [],
  notifications: [],
  uiModals: [],
  view: 'lobby',
  hydrated: false
};

const PERSISTED_KEY = 'trivia-duel-app-state-v2';
const GameStateContext = createContext<GameStateContextValue | undefined>(undefined);

function isAppView(value: unknown): value is AppView {
  return typeof value === 'string' && APP_VIEWS.includes(value as AppView);
}

function viewFromLocation(): { view: AppView; matchId?: string } {
  const params = new URLSearchParams(window.location.search);
  const candidate = params.get('view');
  return {
    view: isAppView(candidate) ? candidate : 'lobby',
    matchId: params.get('matchId') ?? undefined
  };
}

function createGuestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function GameStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const historyDepthRef = useRef(0);
  const audio = useMemo(() => new AudioController(), []);
  const haptics = useMemo(() => new HapticsService(), []);

  const updateState = useCallback((update: Partial<AppState> | ((current: AppState) => Partial<AppState>)) => {
    setState((current) => ({ ...current, ...(typeof update === 'function' ? update(current) : update) }));
  }, []);

  const navigate = useCallback((view: AppView, params: { matchId?: string; replace?: boolean } = {}) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    if (params.matchId) url.searchParams.set('matchId', params.matchId);
    else url.searchParams.delete('matchId');
    const method = params.replace ? 'replaceState' : 'pushState';
    historyDepthRef.current = params.replace ? historyDepthRef.current : historyDepthRef.current + 1;
    window.history[method](
      { triviaDuel: true, depth: historyDepthRef.current, view, matchId: params.matchId },
      '',
      `${url.pathname}${url.search}${url.hash}`
    );
    updateState({ view, matchId: params.matchId });
  }, [updateState]);

  const closeModal = useCallback((name?: string) => {
    updateState((current) => ({
      uiModals: name
        ? current.uiModals.filter((modal) => modal !== name)
        : current.uiModals.slice(0, -1)
    }));
  }, [updateState]);

  const goBack = useCallback(() => {
    if (stateRef.current.uiModals.length) {
      closeModal();
      return;
    }
    if (historyDepthRef.current > 0) {
      window.history.back();
      return;
    }
    if (stateRef.current.view !== 'lobby' || stateRef.current.matchId) {
      navigate('lobby', { replace: true });
    }
  }, [closeModal, navigate]);

  const openModal = useCallback((name: string) => {
    updateState((current) => ({ uiModals: current.uiModals.includes(name) ? current.uiModals : [...current.uiModals, name] }));
  }, [updateState]);

  const pushNotification = useCallback((notification: AlertDTO) => {
    updateState((current) => ({
      inbox: [notification, ...current.inbox].slice(0, 100),
      notifications: current.dndMode ? current.notifications : [notification, ...current.notifications].slice(0, 5)
    }));
  }, [updateState]);

  useEffect(() => {
    let restored: Partial<AppState> = {};
    let persistenceError: string | undefined;
    try {
      const raw = window.localStorage.getItem(PERSISTED_KEY);
      if (raw) restored = JSON.parse(raw) as Partial<AppState>;
    } catch (error) {
      persistenceError = error instanceof Error ? error.message : 'Saved game state could not be loaded.';
    }
    const route = viewFromLocation();
    const guestId = typeof restored.session?.guestId === 'string' && restored.session.guestId
      ? restored.session.guestId
      : createGuestId();
    const sessionToken = window.triviaDuelAuth?.getAccessToken();
    historyDepthRef.current = Number.isInteger(window.history.state?.depth)
      ? Math.max(0, window.history.state.depth)
      : 0;
    setState((current) => ({
      ...current,
      ...restored,
      session: { guestId, authenticated: Boolean(sessionToken) },
      view: route.view,
      matchId: route.matchId,
      hydrated: true,
      persistenceError
    }));
    window.history.replaceState({
      ...(window.history.state ?? {}),
      triviaDuel: true,
      depth: historyDepthRef.current,
      view: route.view,
      matchId: route.matchId
    }, '', window.location.href);

    const onPopState = () => {
      const next = viewFromLocation();
      historyDepthRef.current = Number.isInteger(window.history.state?.depth)
        ? Math.max(0, window.history.state.depth)
        : 0;
      setState((current) => ({ ...current, view: next.view, matchId: next.matchId }));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Backspace' && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        goBack();
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    let disposed = false;
    let removeCapacitorListener: (() => void) | undefined;
    if (Capacitor.isNativePlatform()) {
      void App.addListener('backButton', goBack).then((listener) => {
        if (disposed) void listener.remove();
        else removeCapacitorListener = () => { void listener.remove(); };
      });
    }
    return () => {
      disposed = true;
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      removeCapacitorListener?.();
    };
  }, [goBack]);

  useEffect(() => {
    if (!state.hydrated) return;
    try {
      const {
        session, locale, theme, audioPrefs, alertPrefs, dndMode, currencies, activeMatches,
        currentMatch, draftAvatar, equippedAvatar, avatarItems, pendingMatchMode, draftCategoryId, inbox, notifications
      } = state;
      window.localStorage.setItem(PERSISTED_KEY, JSON.stringify({
        session: { guestId: session.guestId, authenticated: session.authenticated },
        locale, theme, audioPrefs, alertPrefs, dndMode, currencies, activeMatches, currentMatch,
        draftAvatar, equippedAvatar, avatarItems, pendingMatchMode, draftCategoryId, inbox, notifications
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Game state could not be saved.';
      setState((current) => current.persistenceError === message
        ? current
        : { ...current, persistenceError: message });
    }
  }, [state, updateState]);

  useEffect(() => {
    document.documentElement.lang = state.locale === 'fa' ? 'fa-IR' : 'en';
    document.documentElement.dir = getLocaleDir(state.locale);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => document.documentElement.classList.toggle(
      'dark',
      state.theme === 'dark' || state.theme === 'system' && media.matches
    );
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [state.locale, state.theme]);

  useEffect(() => {
    audio.setPreferences(state.audioPrefs);
    haptics.setEnabled(state.audioPrefs.haptics);
  }, [audio, haptics, state.audioPrefs]);

  const value = useMemo<GameStateContextValue>(() => ({
    state, updateState, navigate, goBack, openModal, closeModal, pushNotification, audio, haptics
  }), [state, updateState, navigate, goBack, openModal, closeModal, pushNotification, audio, haptics]);

  return <GameStateContext.Provider value={value}>{children}</GameStateContext.Provider>;
}

export function useGameState(): GameStateContextValue {
  const context = useContext(GameStateContext);
  if (!context) throw new Error('useGameState must be used inside GameStateProvider.');
  return context;
}
