import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { checkBucket, checkGridSplit } from '../test/clock-laws';

/**
 * The clock helpers against BigInt arithmetic on random times (#26 AC5), at
 * their full counts (#543). The unit suite checks chosen times through the
 * same checks (test/clock.test.ts).
 */

const safeTime = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER });
const interval = fc.integer({ min: 1, max: 86_400_000 });

describe('hour buckets', () => {
  it('agree with exact BigInt arithmetic at every magnitude', async () => {
    await fc.assert(
      fc.property(safeTime, (t) => {
        checkBucket(t);
        return false;
      }),
      { numRuns: 5000 },
    );
  });
});

describe('the automation grid', () => {
  it('splits exactly: ticks(a, b) + ticks(b, c) = ticks(a, c)', async () => {
    await fc.assert(
      fc.property(
        fc.array(safeTime, { minLength: 3, maxLength: 3 }),
        interval,
        checkGridSplit,
      ),
      { numRuns: 5000 },
    );
  });
});
