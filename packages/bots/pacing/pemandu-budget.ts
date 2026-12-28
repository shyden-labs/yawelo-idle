/**
 * Pemandu's CPU budget a purchase on CI, in µs (#297 AC3, #1453).
 *
 * Set from CI's measured spread (#1453 AC2, 60 build-and-test runs from
 * 2026-12-27): the same code's fastest-of-6 figure runs from 37.7 to
 * 109.7 µs, and by runner CPU from a 42.1 µs median (EPYC 9V45) to 82.4
 * (EPYC 7763), so the spread is between machines, not within a run: the
 * 109.7 µs run's six catch-ups were all 109.7 or more, which the fastest of
 * 6 cannot remove. 160 µs is about 1.5x the slowest figure measured, and
 * still about half of what the code before #297 (about 8x slower, #297 AC1)
 * would cost on the fastest runner measured.
 */
export const PEMANDU_CEILING_US = 160;
