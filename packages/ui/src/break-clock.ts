/**
 * The break reminder's clock (#1415, Komdigi AD01): play time counts only
 * while the game is shown, and a reminder is due after an hour of it. Each
 * function takes the time it is called at and returns a new clock, so the
 * screen owns the timer and the tests own the time.
 */

/** Play time between reminders: the hourly break Nintendo advises ("Take a 10 to 15 minute break every hour"). */
export const BREAK_AFTER_MS = 60 * 60 * 1000;

export interface BreakClock {
  /** Time counted in front before `shownSince`. */
  readonly playedMs: number;
  /** When the game was last shown, or null while it is hidden. */
  readonly shownSince: number | null;
}

/** A new clock at `at`, counting from now when the game is shown. */
export const startClock = (at: number, visible: boolean): BreakClock => ({
  playedMs: 0,
  shownSince: visible ? at : null,
});

/** The game came to the front at `at`. */
export const shown = (clock: BreakClock, at: number): BreakClock =>
  clock.shownSince === null ? { ...clock, shownSince: at } : clock;

/** The game went to the back at `at`: the time in front so far is kept. */
export const hidden = (clock: BreakClock, at: number): BreakClock =>
  clock.shownSince === null
    ? clock
    : { playedMs: played(clock, at), shownSince: null };

/** The player dismissed the reminder at `at`: the hour starts again. */
export const dismissed = (clock: BreakClock, at: number): BreakClock =>
  startClock(at, clock.shownSince !== null);

/** Whether an hour in front has passed by `at`. */
export const breakDue = (clock: BreakClock, at: number): boolean =>
  played(clock, at) >= BREAK_AFTER_MS;

const played = (clock: BreakClock, at: number): number =>
  clock.playedMs + (clock.shownSince === null ? 0 : at - clock.shownSince);
