import { Num } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { formatNum, formatPercent, parseScientific } from '../src/format-num';
import type { UiLocale } from '../src/i18n/catalogue';
import { withinPrecision } from './num-precision';

/**
 * The shared number formatter (#129; spec §6.3, DN9, H10). Below a million a
 * number is shown in full; from a million to a quadrillion `words` and
 * `short` take the browser's CLDR compact forms in the player's language;
 * past that, and below 0.01, every notation is scientific, and the label a
 * screen reader reads says it in words. CLDR joins Indonesian short forms
 * with a no-break space (U+00A0), so "1,23 jt" never wraps apart.
 */
const at = (m: number, e: number): Num => Num.fromTuple([m, e]);

type Row = readonly [
  name: string,
  value: Num,
  locale: UiLocale,
  words: string,
  short: string,
  scientific: string,
  label: string,
];

const rows: readonly Row[] = [
  ['zero', Num.from(0), 'en', '0', '0', '0', '0'],
  ['negative zero', Num.from(-0), 'en', '0', '0', '0', '0'],
  ['999', Num.from(999), 'en', '999', '999', '999', '999'],
  ['12.345', Num.from(12.345), 'en', '12.3', '12.3', '12.3', '12.3'],
  ['0.0123', Num.from(0.0123), 'en', '0.0123', '0.0123', '0.0123', '0.0123'],
  ['1,000', Num.from(1000), 'en', '1,000', '1,000', '1e3', '1,000'],
  ['999,999', Num.from(999_999), 'en', '999,999', '999,999', '1e6', '999,999'],
  [
    '999,999.6',
    Num.from(999_999.6),
    'en',
    '1 million',
    '1M',
    '1e6',
    '1 million',
  ],
  ['1e6', Num.from(1e6), 'en', '1 million', '1M', '1e6', '1 million'],
  [
    '1.234e6',
    Num.from(1.234e6),
    'en',
    '1.23 million',
    '1.23M',
    '1.23e6',
    '1.23 million',
  ],
  [
    '-2.5e7',
    Num.from(-2.5e7),
    'en',
    '-25 million',
    '-25M',
    '-2.5e7',
    '-25 million',
  ],
  [
    '9.99e14',
    Num.from(9.99e14),
    'en',
    '999 trillion',
    '999T',
    '9.99e14',
    '999 trillion',
  ],
  [
    '9.996e14, which rounds to 1e15',
    Num.from(9.996e14),
    'en',
    '1e15',
    '1e15',
    '1e15',
    '1 times ten to the power of 15',
  ],
  [
    '1e15',
    Num.from(1e15),
    'en',
    '1e15',
    '1e15',
    '1e15',
    '1 times ten to the power of 15',
  ],
  [
    '1e100',
    at(1, 100),
    'en',
    '1e100',
    '1e100',
    '1e100',
    '1 times ten to the power of 100',
  ],
  [
    '1.5e400, beyond Number',
    at(1.5, 400),
    'en',
    '1.5e400',
    '1.5e400',
    '1.5e400',
    '1.5 times ten to the power of 400',
  ],
  [
    '-1.5e400',
    at(-1.5, 400),
    'en',
    '-1.5e400',
    '-1.5e400',
    '-1.5e400',
    '-1.5 times ten to the power of 400',
  ],
  [
    '0.005',
    Num.from(0.005),
    'en',
    '5e-3',
    '5e-3',
    '5e-3',
    '5 times ten to the power of -3',
  ],
  [
    'the smallest positive number',
    Num.from(5e-324),
    'en',
    '4.94e-324',
    '4.94e-324',
    '4.94e-324',
    '4.94 times ten to the power of -324',
  ],
  ['12.345', Num.from(12.345), 'id', '12,3', '12,3', '12,3', '12,3'],
  ['1,000', Num.from(1000), 'id', '1.000', '1.000', '1e3', '1.000'],
  [
    '1.234e6',
    Num.from(1.234e6),
    'id',
    '1,23 juta',
    '1,23\u00a0jt',
    '1,23e6',
    '1,23 juta',
  ],
  ['1e9', Num.from(1e9), 'id', '1 miliar', '1\u00a0M', '1e9', '1 miliar'],
  ['1e12', Num.from(1e12), 'id', '1 triliun', '1\u00a0T', '1e12', '1 triliun'],
  [
    '1.5e400',
    at(1.5, 400),
    'id',
    '1,5e400',
    '1,5e400',
    '1,5e400',
    '1,5 kali sepuluh pangkat 400',
  ],
];

const cases = rows.flatMap(([name, value, locale, w, s, sc, label]) =>
  (
    [
      ['words', w],
      ['short', s],
      ['scientific', sc],
    ] as const
  ).map(
    ([notation, text]) => [name, notation, locale, value, text, label] as const,
  ),
);

describe('formatNum (AC1, AC2)', () => {
  it.each(cases)(
    '%s in %s, %s, reads as its text and label',
    (_name, notation, locale, value, text, label) => {
      expect(formatNum(value, notation, locale)).toEqual({ text, label });
    },
  );
});

describe('the scientific form parses back within its precision (AC4)', () => {
  it.each(rows)('%s, in %s', (_name, value, locale) => {
    const { text } = formatNum(value, 'scientific', locale);
    expect(withinPrecision(parseScientific(text, locale), value)).toBe(true);
  });
});

describe('parseScientific', () => {
  it.each([
    ['en', '1.23e6', [1.23, 6]],
    ['id', '1,23e6', [1.23, 6]],
    ['en', '-1.5e400', [-1.5, 400]],
    ['en', '4.94e-324', [4.94, -324]],
    ['en', '0.0123', [1.23, -2]],
    ['en', '1,000', [1, 3]],
    ['id', '1.000', [1, 3]],
    ['en', '0', [0, 0]],
  ] as const)('in %s, reads "%s"', (locale, text, tuple) => {
    const [m, e] = Num.toTuple(parseScientific(text, locale));
    expect(e).toBe(tuple[1]);
    expect(m).toBeCloseTo(tuple[0], 12);
  });

  it.each([
    ['en', ''],
    ['en', 'abc'],
    ['en', '1e'],
    ['en', '1.2.3e4'],
    ['id', '1,2,3'],
    ['en', '1e5.5'],
  ] as const)('in %s, refuses "%s"', (locale, text) => {
    expect(() => parseScientific(text, locale)).toThrow(RangeError);
  });
});

/**
 * A percentage in the player's language (#144 AC1, Text size), by the
 * browser's CLDR percent pattern (ECMA-402 `style: 'percent'`), so no "%"
 * is written by hand in a screen. Both languages put the sign after the
 * digits with no space.
 */
describe('formatPercent', () => {
  it.each([
    ['en', 100, '100%'],
    ['en', 125, '125%'],
    ['en', 200, '200%'],
    ['id', 100, '100%'],
    ['id', 175, '175%'],
  ] as const)('in %s, writes %i as "%s"', (locale, value, text) => {
    expect(formatPercent(value, locale)).toBe(text);
  });
});
