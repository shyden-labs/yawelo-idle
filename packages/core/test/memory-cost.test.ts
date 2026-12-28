import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * How many det-math calls one R costs (#1467 AC3). Pemandu's purchase figure
 * rose 18% with FSRS-7 (#886), and det-math is software maths, so each call
 * is the cost. The two model constants FSRS-7's traces read, ln(w25) and the
 * slow trace's expm1(-ln(w26) / w24), are worked out once, not per word.
 * The golden vectors pin that the figures themselves are unchanged.
 */
const calls = vi.hoisted(() => ({ count: 0 }));

vi.mock('../src/det-math.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/det-math.ts')>();
  const counted =
    <A extends unknown[]>(f: (...args: A) => number) =>
    (...args: A): number => {
      calls.count += 1;
      return f(...args);
    };
  return {
    ...real,
    exp: counted(real.exp),
    expm1: counted(real.expm1),
    ln: counted(real.ln),
    log1p: counted(real.log1p),
    pow: counted(real.pow),
  };
});

const { meanRetrievability, retrievability } = await import(
  '../src/memory.ts'
);

const STATE = { stability: 12, stabilityFast: 0.8, difficulty: 6 };

describe('det-math calls for one R (#1467 AC3)', () => {
  beforeEach(() => {
    calls.count = 0;
  });

  it('retrievability makes 10', () => {
    retrievability(STATE, 3);
    expect(calls.count).toBe(10);
  });

  it('meanRetrievability makes 14', () => {
    meanRetrievability(STATE, 3, 1 / 24);
    expect(calls.count).toBe(14);
  });
});
