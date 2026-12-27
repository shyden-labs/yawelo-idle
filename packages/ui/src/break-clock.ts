/** Stub for the red run (#1415): the shapes only, no behaviour yet. */
export interface BreakClock {
  readonly playedMs: number;
  readonly shownSince: number | null;
}
export const BREAK_AFTER_MS = 0;
export const startClock = (_at: number, _visible: boolean): BreakClock => ({
  playedMs: 0,
  shownSince: null,
});
export const shown = (clock: BreakClock, _at: number): BreakClock => clock;
export const hidden = (clock: BreakClock, _at: number): BreakClock => clock;
export const dismissed = (clock: BreakClock, _at: number): BreakClock => clock;
export const breakDue = (_clock: BreakClock, _at: number): boolean => false;
