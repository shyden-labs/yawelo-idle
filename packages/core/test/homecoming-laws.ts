import { expect } from 'vitest';
import { comeHome, souvenirGain } from '../src/homecoming';
import type { GameState } from '../src/state';
import { at, course, LAST, PLENTY_AT_6 } from './voyage-course';

/**
 * Pecorella's rule (layered prestige §3.2, #1368 AC3), as one check: a voyage
 * ended at destination `i` after `days` days, with `earned` stamps this
 * voyage, never yields more souvenirs a day than the same voyage finished.
 * Only the last destination pays at all, so an earlier end yields 0 a day.
 * The properties suite draws the cases (properties/homecoming.test.ts); the
 * unit suite runs chosen ones (test/homecoming.test.ts).
 */
export function checkPecorella(i: number, earned: number, days: number): void {
  // Every goal met with room to spare, so only the destination decides.
  const s: GameState = at(i, { stampsEarned: earned, held: PLENTY_AT_6 * 1e6 });
  const result = comeHome(course, s);
  const early = result.ok ? result.state.layers.homecoming.earned : 0;
  const finished = souvenirGain(
    course,
    at(LAST, { stampsEarned: earned, stampsHeld: earned }),
  );
  expect(i === LAST || early === 0).toBe(true);
  expect(early / days).toBeLessThanOrEqual(finished / days);
}
