import { describe, expect, it } from 'vitest';
import {
  englishAt,
  readReports,
  reviewText,
  REVIEW_SQL,
  type Cf,
  type StoredReport,
} from '../../scripts/review-reports';

/**
 * The read-only review script (#855 AC5): it reads the waiting reports from
 * the site's D1 with one SELECT and prints each beside the English source of
 * every key it matched. `cf d1 query` prints the API's `result` (#1238): a
 * list of `{ results, success, meta }`, one per statement. These cases drive
 * it with that JSON; the first run against DEV proves it against Cloudflare.
 */
const ID = '00000000-0000-4000-8000-000000000001';

const row = (over: Partial<StoredReport> = {}): StoredReport => ({
  id: 'r1',
  received_at: '2026-12-29T10:00:00.000Z',
  locale: 'id',
  page: 'home',
  quote: 'Segera hadir',
  keys: '["hero.badge"]',
  suggestion: 'Akan datang',
  note: '',
  ...over,
});

const printed = (rows: unknown, success = true) =>
  JSON.stringify([{ results: rows, success, meta: {} }]);

const COPY = {
  hero: { badge: 'Coming soon', tagline: 'Learn by playing' },
  titles: { home: 'Yawelo Idle' },
  count: 3,
};

describe('englishAt', () => {
  it('reads a nested string by its dot path', () => {
    expect(englishAt(COPY, 'hero.badge')).toBe('Coming soon');
  });

  it('reads a top-level string', () => {
    expect(englishAt({ a: 'x' }, 'a')).toBe('x');
  });

  it.each([
    ['a key the copy lacks', 'hero.missing'],
    ['a path through a string', 'hero.badge.more'],
    ['a key that ends on an object', 'hero'],
    ['a key that ends on a number', 'count'],
    ['an empty key', ''],
    ['a prototype key', 'toString'],
    ['a path through the prototype', 'constructor.name'],
  ])('gives undefined for %s', (_name, key) => {
    expect(englishAt(COPY, key)).toBeUndefined();
  });
});

describe('readReports', () => {
  it('asks cf for the one SELECT and nothing else', () => {
    const calls: (readonly string[])[] = [];
    const cf: Cf = (args) => {
      calls.push(args);
      return printed([]);
    };
    readReports(cf, ID);
    expect(calls).toEqual([['d1', 'query', ID, '--sql', REVIEW_SQL]]);
  });

  it('only reads: its SQL is a single SELECT, oldest first', () => {
    expect(REVIEW_SQL).toMatch(/^SELECT /);
    expect(REVIEW_SQL).not.toContain(';');
    expect(REVIEW_SQL).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE)\b/i,
    );
    expect(REVIEW_SQL).toMatch(/ORDER BY received_at, id$/);
  });

  it('returns the rows cf printed', () => {
    const rows = [row(), row({ id: 'r2' })];
    expect(readReports(() => printed(rows), ID)).toEqual(rows);
  });

  it.each([
    ['text that is not JSON', 'oops'],
    ['an object, not a list', JSON.stringify({ results: [] })],
    ['an empty list', '[]'],
    [
      'two statements',
      JSON.stringify([
        { results: [], success: true },
        { results: [], success: true },
      ]),
    ],
    ['a failed statement', printed([], false)],
    [
      'results that are not a list',
      JSON.stringify([{ results: {}, success: true }]),
    ],
    ['a row missing a column', printed([{ ...row(), note: undefined }])],
    ['a row with a number for text', printed([{ ...row(), quote: 7 }])],
  ])('throws, naming what cf printed, on %s', (_name, output) => {
    expect(() => readReports(() => output, ID)).toThrow(output);
  });

  it.each([['not-a-uuid'], [''], [`${ID};`]])(
    'refuses a database id that is not a UUID: %s',
    (id) => {
      const cf: Cf = () => {
        throw new Error('cf must not be called');
      };
      expect(() => readReports(cf, id)).toThrow(/UUID/);
    },
  );
});

/** Every control character but the newline the review's own lines use. */
const controlCharacters = (text: string): string[] =>
  Array.from(text.matchAll(/\p{Cc}/gu), (match) => match[0]).filter(
    (c) => c !== '\n',
  );

describe('reviewText', () => {
  const lookup = (key: string) => englishAt(COPY, key);

  it('prints each report with its fields and the English of each key', () => {
    expect(reviewText([row()], lookup)).toBe(
      [
        '1 report waiting.',
        '',
        'Report r1, 2026-12-29T10:00:00.000Z, id, page home',
        '  Quote:      "Segera hadir"',
        '  Suggestion: "Akan datang"',
        '  Note:       (none)',
        '  hero.badge',
        '    English:  "Coming soon"',
        '',
      ].join('\n'),
    );
  });

  it('prints every matched key in order', () => {
    const text = reviewText(
      [row({ keys: '["hero.tagline","titles.home"]' })],
      lookup,
    );
    expect(text).toContain(
      [
        '  hero.tagline',
        '    English:  "Learn by playing"',
        '  titles.home',
        '    English:  "Yawelo Idle"',
      ].join('\n'),
    );
  });

  it('says when a key has no English source', () => {
    const text = reviewText([row({ keys: '["gone.key"]' })], lookup);
    expect(text).toContain('  gone.key\n    English:  (not in the copy)');
  });

  it('says when the stored keys are not a list of strings', () => {
    for (const keys of ['nope', '{}', '[1]']) {
      expect(reviewText([row({ keys })], lookup)).toContain(
        `  Keys:       unreadable: ${JSON.stringify(keys)}`,
      );
    }
  });

  it('counts several reports and prints them in the order given', () => {
    const text = reviewText([row(), row({ id: 'r2' })], lookup);
    expect(text.startsWith('2 reports waiting.\n')).toBe(true);
    expect(text.indexOf('Report r1')).toBeLessThan(text.indexOf('Report r2'));
  });

  it('says so when nothing waits', () => {
    expect(reviewText([], lookup)).toBe('No reports waiting.\n');
  });

  it('quotes visitor text so no control character reaches the terminal', () => {
    const text = reviewText(
      [row({ quote: 'a\u001b[31mred', suggestion: 'b\nc', note: 'd\u0007' })],
      lookup,
    );
    expect(controlCharacters(text)).toEqual([]);
    expect(text).toContain('  Quote:      "a\\u001b[31mred"');
    expect(text).toContain('  Suggestion: "b\\nc"');
    expect(text).toContain('  Note:       "d\\u0007"');
  });

  it.each([
    ['delete', '\u007f'],
    ['a C1 control', '\u009b'],
  ])('escapes %s, which JSON leaves raw', (_name, c) => {
    const text = reviewText([row({ quote: `a${c}b` })], lookup);
    expect(controlCharacters(text)).toEqual([]);
    expect(text).toContain(
      `  Quote:      "a\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}b"`,
    );
  });

  it('quotes the id, locale and page too when they hold control characters', () => {
    const text = reviewText(
      [row({ id: 'r\u001b', locale: 'i\nd', page: 'h\u0000' })],
      lookup,
    );
    expect(controlCharacters(text)).toEqual([]);
  });
});
