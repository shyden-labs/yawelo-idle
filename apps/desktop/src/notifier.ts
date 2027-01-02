import type { LocalNotification, Outcome } from '@yawelo-idle/platform';

/** The longest delay a Node timer holds: a longer one fires at once. */
export const MAX_TIMER_MS = 2 ** 31 - 1;

/** What the notifier needs from the main process, injected so it can be tested. */
export interface NotifierHost {
  now(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
  show(notification: { readonly title: string; readonly body: string }): void;
  /** Whether this system shows notifications at all. */
  supported(): boolean;
}

export interface Notifier {
  schedule(notification: LocalNotification): Outcome;
  cancel(id: string): Outcome;
}

/**
 * Shows each notification the game schedules at its time, one per id: a new
 * schedule for an id replaces the old one. A time further off than one timer
 * can wait is reached by re-arming. Nothing is shown that the game did not
 * schedule; the opt-in and one-a-day rule are the game's (#264).
 */
export function createNotifier(host: NotifierHost): Notifier {
  const timers = new Map<string, unknown>();

  const arm = (notification: LocalNotification): void => {
    const wait = Math.max(0, notification.atMs - host.now());
    if (wait > MAX_TIMER_MS) {
      timers.set(
        notification.id,
        host.setTimer(() => {
          arm(notification);
        }, MAX_TIMER_MS),
      );
      return;
    }
    timers.set(
      notification.id,
      host.setTimer(() => {
        timers.delete(notification.id);
        host.show({ title: notification.title, body: notification.body });
      }, wait),
    );
  };

  const cancel = (id: string): Outcome => {
    if (timers.has(id)) {
      host.clearTimer(timers.get(id));
      timers.delete(id);
    }
    return { done: true };
  };

  return {
    schedule(notification) {
      if (!host.supported()) {
        return { done: false, reason: 'this system shows no notifications' };
      }
      cancel(notification.id);
      arm(notification);
      return { done: true };
    },
    cancel,
  };
}
