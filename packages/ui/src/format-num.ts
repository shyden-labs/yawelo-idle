import { Num } from '@yawelo-idle/core';
import { t, type UiLocale } from './i18n/catalogue';

/**
 * The one path every screen formats a number by (#129; spec §6.3, DN9, H10;
 * tests/guards/number-formatting.test.ts holds every other file to it).
 *
 * - Below a million, every notation shows the number itself, to three
 *   significant figures below 1,000 and whole above ("12.3", "12,345").
 * - From a million to below a quadrillion, `words` and `short` take the
 *   browser's CLDR compact forms in the player's language ("1.23 million",
 *   "1,23 juta"; "1.23M", "1,23 jt"), and `scientific` shows "1.23e6".
 * - From a quadrillion up, and below 0.01, every notation is scientific,
 *   since CLDR's compact forms stop at trillions ("1000T").
 *
 * Every result carries a label in the words form, for screen readers:
 * scientific text reads as "1.5 times ten to the power of 400". Which range
 * a number falls in is judged after rounding to three significant figures,
 * so 9.996e14 is "1e15", never "1000 trillion".
 */
export type Notation = 'words' | 'short' | 'scientific';

export const NOTATIONS: readonly Notation[] = ['words', 'short', 'scientific'];

/** A number as shown, and as a screen reader should say it. */
export interface Formatted {
  readonly text: string;
  readonly label: string;
}

/** The exponent from which, and below which, every notation is scientific. */
const COMPACT_END = 15;
const PLAIN_START = -2;

/** A number to three significant figures: sign, mantissa 1 to 9.99, exponent. */
interface Rounded {
  readonly negative: boolean;
  readonly mantissa: number;
  readonly exponent: number;
}

function rounded(n: Num): Rounded {
  const [m, e] = Num.toTuple(n);
  const mantissa = Math.round(Math.abs(m) * 100) / 100;
  return mantissa >= 10
    ? { negative: m < 0, mantissa: 1, exponent: e + 1 }
    : { negative: m < 0, mantissa, exponent: e };
}

function mantissaText(r: Rounded, locale: UiLocale): string {
  const digits = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(r.mantissa);
  return r.negative ? `-${digits}` : digits;
}

function scientific(r: Rounded, locale: UiLocale): Formatted {
  const mantissa = mantissaText(r, locale);
  return {
    text: `${mantissa}e${String(r.exponent)}`,
    label: t(locale, 'number.timesTenToThe', {
      mantissa,
      exponent: String(r.exponent),
    }),
  };
}

/**
 * The words or short text of a number in the plain or compact range. Below
 * 1,000 (after rounding) it keeps three significant figures; below a
 * million (after rounding to a whole number) it is whole; above, compact.
 */
function inFull(
  n: Num,
  r: Rounded,
  notation: Notation,
  locale: UiLocale,
): string {
  const x = Num.toNumber(n);
  if (r.exponent < 3) {
    return new Intl.NumberFormat(locale, {
      maximumSignificantDigits: 3,
    }).format(x);
  }
  if (Math.round(Math.abs(x)) < 1e6) {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
      x,
    );
  }
  return new Intl.NumberFormat(locale, {
    notation: 'compact',
    compactDisplay: notation === 'short' ? 'short' : 'long',
    maximumSignificantDigits: 3,
  }).format(x);
}

export function formatNum(
  n: Num,
  notation: Notation,
  locale: UiLocale,
): Formatted {
  if (Num.toTuple(n)[0] === 0) return { text: '0', label: '0' };
  const r = rounded(n);
  if (r.exponent >= COMPACT_END || r.exponent < PLAIN_START) {
    return scientific(r, locale);
  }
  const label = inFull(n, r, 'words', locale);
  if (notation === 'scientific' && r.exponent >= 3) {
    return { text: scientific(r, locale).text, label };
  }
  return { text: inFull(n, r, notation, locale), label };
}

/** The decimal and grouping marks of `locale`, as Intl writes them. */
function marks(locale: UiLocale): { decimal: string; group: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234.5);
  const mark = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return { decimal: mark('decimal'), group: mark('group') };
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

/**
 * The Num a `scientific` text stands for (#129 AC4): "1.23e6", "-1,5e400"
 * or a plain "0.0123" or "1,000", in `locale`'s marks. Anything else is a
 * RangeError.
 */
export function parseScientific(text: string, locale: UiLocale): Num {
  const { decimal, group } = marks(locale);
  const d = escaped(decimal);
  const g = escaped(group);
  const shape = new RegExp(
    String.raw`^(-?)(\d{1,3}(?:${g}\d{3})*|\d+)(?:${d}(\d+))?(?:e(-?\d+))?$`,
  );
  const match = shape.exec(text);
  if (match === null) {
    throw new RangeError(`parseScientific: not a number: "${text}"`);
  }
  const [, sign = '', whole = '', fraction = '', exponent = '0'] = match;
  const digits = Number(`${whole.replaceAll(group, '')}.${fraction || '0'}`);
  const value = Num.mul(
    Num.from(sign === '-' ? -digits : digits),
    Num.pow(Num.from(10), Number(exponent)),
  );
  return value;
}

/** A percentage in the player's language (#144 AC1). */
export function formatPercent(value: number, locale: UiLocale): string {
  return new Intl.NumberFormat(locale, { style: 'percent' }).format(
    value / 100,
  );
}
