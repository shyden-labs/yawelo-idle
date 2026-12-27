import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { checkPecorella } from '../test/homecoming-laws';
import { LAST } from '../test/voyage-course';

/**
 * Pecorella's rule on random voyages (#1368 AC3; layered prestige §3.2): the
 * destination the voyage ends at, the stamps it earned and the days it took.
 * The unit suite checks chosen voyages through the same check
 * (test/homecoming.test.ts).
 */

describe("souvenirs (AC3, Pecorella's rule)", () => {
  it('ending a voyage early never yields more souvenirs per day than finishing it', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: LAST }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 1, max: 3650 }),
        (i, earned, days) => {
          checkPecorella(i, earned, days);
        },
      ),
      { numRuns: 300 },
    );
  });
});
