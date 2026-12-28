import { dispatchAlertEvent, type AlertEventType, type AlertPreferences } from '@trivia-duel/shared';

const INBOX_KEY = 'trivia-duel-inbox';

export function dispatchToInbox(
  type: AlertEventType,
  preferences: AlertPreferences,
  inActiveDuel: boolean,
  notify: (message: string) => void
) {
  const outcome = dispatchAlertEvent(type, preferences, inActiveDuel);
  if (outcome.storedInInbox && typeof window !== 'undefined') {
    const current = JSON.parse(window.localStorage.getItem(INBOX_KEY) ?? '[]') as unknown[];
    current.unshift({ id: crypto.randomUUID(), type, createdAtMs: Date.now(), read: false });
    window.localStorage.setItem(INBOX_KEY, JSON.stringify(current.slice(0, 100)));
  }
  if (outcome.showedBanner) notify(type);
  return outcome;
}
