import { describe, expect, it } from 'vitest';
import { PEMANDU_CEILING_US } from '../pacing/pemandu-budget';

/**
 * The pacing step's Pemandu budget (#1453), set from CI's measured spread.
 * Every figure here is measured: build-and-test run 52199327560 gave
 * 109.7 µs a purchase at its fastest of 6, the slowest of 60 runs; the
 * fastest run of the 60 gave 37.7 µs; and on the laptop the code before
 * #297 cost about 119 µs against the present code's 15 (#297 AC1).
 */
const SLOWEST_CI_US = 109.7;
const FASTEST_CI_US = 37.7;
const OLD_CODE_SLOWDOWN = 119 / 15;

describe("Pemandu's CI budget (#1453)", () => {
  it('admits the slowest CI figure measured', () => {
    expect(SLOWEST_CI_US).toBeLessThan(PEMANDU_CEILING_US);
  });

  it('refuses a slide back to the code before #297, even on the fastest runner measured', () => {
    expect(FASTEST_CI_US * OLD_CODE_SLOWDOWN).toBeGreaterThan(
      PEMANDU_CEILING_US,
    );
  });
});
