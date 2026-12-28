import { Num } from '@yawelo-idle/core';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  formatNum,
  NOTATIONS,
  parseScientific,
  type Notation,
} from '../src/format-num';
import type { UiLocale } from '../src/i18n/catalogue';
import { withinPrecision } from '../test/num-precision';

/**
 * The shared number formatter over every Num the core can hold (#129 AC2,
 * AC4). The unit suite (test/format-num.test.ts) checks the boundary values.
 */
const at = (m: number, e: number): Num => Num.fromTuple([m, e]);

const locales: readonly UiLocale[] = ['en', 'id'];

/** Any Num the core can hold, from far below 1 to far past 1e308. */
const anyNum = fc
  .tuple(
    fc.double({ min: 1, max: 10, maxExcluded: true, noNaN: true }),
    fc.integer({ min: -400, max: 400 }),
    fc.boolean(),
  )
  .map(([m, e, negative]) => at(negative ? -m : m, e));

const notationAndLocale = NOTATIONS.flatMap((notation) =>
  locales.map((locale) => [notation, locale] as const),
);

describe('no number renders NaN, Infinity or a blank (AC2)', () => {
  it.each(notationAndLocale)('%s, %s', async (notation: Notation, locale) => {
    await fc.assert(
      fc.property(anyNum, (n) => {
        const { text, label } = formatNum(n, notation, locale);
        for (const shown of [text, label]) {
          expect(shown.trim()).not.toBe('');
          expect(shown).not.toMatch(/NaN|Infinity|∞/);
        }
      }),
    );
  });
});

describe('the scientific form parses back within its precision (AC4)', () => {
  it.each(locales)('%s', async (locale) => {
    await fc.assert(
      fc.property(anyNum, (n) => {
        const { text } = formatNum(n, 'scientific', locale);
        expect(withinPrecision(parseScientific(text, locale), n)).toBe(true);
      }),
    );
  });
});
