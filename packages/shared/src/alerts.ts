export type AlertEventType =
  | 'opponent_turn_completed'
  | 'friend_invite'
  | 'match_finished'
  | 'daily_limit_reset';

export type AlertPreferences = Record<AlertEventType, boolean> & {
  dndDuringDuel: boolean;
  muteAll: boolean;
  sfxEnabled?: boolean;
};

export interface DispatchOutcome {
  storedInInbox: boolean;
  showedBanner: boolean;
  playedSound: boolean;
  reason: 'DELIVERED' | 'SUPPRESSED_BY_DND' | 'DISABLED_BY_PREF' | 'DELIVERED_MUTED';
}

export function dispatchAlertEvent(
  type: AlertEventType,
  preferences: AlertPreferences,
  inActiveDuel: boolean
): DispatchOutcome {
  if (!preferences[type]) {
    return { storedInInbox: false, showedBanner: false, playedSound: false, reason: 'DISABLED_BY_PREF' };
  }
  if (inActiveDuel && preferences.dndDuringDuel) {
    return { storedInInbox: true, showedBanner: false, playedSound: false, reason: 'SUPPRESSED_BY_DND' };
  }
  return {
    storedInInbox: true,
    showedBanner: true,
    playedSound: !preferences.muteAll && preferences.sfxEnabled !== false,
    reason: preferences.muteAll || preferences.sfxEnabled === false ? 'DELIVERED_MUTED' : 'DELIVERED'
  };
}
