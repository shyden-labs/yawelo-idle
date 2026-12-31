/**
 * Prints the translation-mistake reports waiting in the site's D1, each
 * beside the English source of every key it matched (#855 AC5). Read-only:
 * one SELECT, nothing written.
 *
 *     node scripts/review-reports.ts <database-id>
 */

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { COPY } from '../apps/site/src/copy.ts';

/** Runs `cf <args>` and returns what it printed on stdout: JSON alone. */
export type Cf = (args: readonly string[]) => string;

/** One `reports` row as D1 returns it (apps/site/migrations/0001_reports.sql). */
export interface StoredReport {
  id: string;
  received_at: string;
  locale: string;
  page: string;
  quote: string;
  /** JSON array of the matched catalogue keys. */
  keys: string;
  suggestion: string;
  note: string;
}

/** The one statement the script runs: every waiting report, oldest first. */
export const REVIEW_SQL =
  'SELECT id, received_at, locale, page, quote, keys, suggestion, note FROM reports ORDER BY received_at, id';

const COLUMNS = [
  'id',
  'received_at',
  'locale',
  'page',
  'quote',
  'keys',
  'suggestion',
  'note',
] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The English string at a catalogue key's dot path, or undefined when there is none. */
export function englishAt(copy: unknown, key: string): string | undefined {
  if (key === '') return undefined;
  let node: unknown = copy;
  for (const part of key.split('.')) {
    if (!isRecord(node) || !Object.hasOwn(node, part)) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function isStoredReport(value: unknown): value is StoredReport {
  return (
    isRecord(value) &&
    COLUMNS.every((column) => typeof value[column] === 'string')
  );
}

/** Reads every waiting report with REVIEW_SQL; anything unexpected throws, naming what cf printed. */
export function readReports(cf: Cf, databaseId: string): StoredReport[] {
  if (!UUID.test(databaseId))
    throw new Error(
      `The database id must be a UUID, not ${JSON.stringify(databaseId)}`,
    );
  const output = cf(['d1', 'query', databaseId, '--sql', REVIEW_SQL]);
  const fail = (why: string) =>
    new Error(`cf d1 query printed ${why}: ${output}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(output) as unknown;
  } catch {
    throw fail('no JSON');
  }
  if (!Array.isArray(parsed) || parsed.length !== 1)
    throw fail('no list of one statement');
  const [statement] = parsed as unknown[];
  if (!isRecord(statement) || statement.success !== true)
    throw fail('a failed statement');
  const rows = statement.results;
  if (!Array.isArray(rows)) throw fail('no rows');
  if (!rows.every(isStoredReport))
    throw fail('a row without every column as text');
  return rows;
}

/** Visitor text, quoted so no control character reaches the terminal. */
const quoted = (text: string): string =>
  JSON.stringify(text).replaceAll(
    /\p{Cc}/gu,
    (c) => `\\u${(c.codePointAt(0) ?? 0).toString(16).padStart(4, '0')}`,
  );

const orNone = (text: string): string =>
  text === '' ? '(none)' : quoted(text);

function keysOf(stored: string): string[] | undefined {
  try {
    const keys = JSON.parse(stored) as unknown;
    return Array.isArray(keys) && keys.every((key) => typeof key === 'string')
      ? keys
      : undefined;
  } catch {
    return undefined;
  }
}

/** Plain when printable, else quoted: ids, dates, locales and keys stay readable. */
const quotedBare = (text: string): string => {
  const inner = quoted(text).slice(1, -1);
  return inner === text ? text : quoted(text);
};

function reportBlock(
  report: StoredReport,
  englishOf: (key: string) => string | undefined,
): string[] {
  const lines = [
    `Report ${quotedBare(report.id)}, ${quotedBare(report.received_at)}, ${quotedBare(report.locale)}, page ${quotedBare(report.page)}`,
    `  Quote:      ${quoted(report.quote)}`,
    `  Suggestion: ${orNone(report.suggestion)}`,
    `  Note:       ${orNone(report.note)}`,
  ];
  const keys = keysOf(report.keys);
  if (keys === undefined) {
    lines.push(`  Keys:       unreadable: ${quoted(report.keys)}`);
  } else {
    for (const key of keys) {
      const english = englishOf(key);
      lines.push(
        `  ${quotedBare(key)}`,
        `    English:  ${english === undefined ? '(not in the copy)' : quoted(english)}`,
      );
    }
  }
  lines.push('');
  return lines;
}

/** The review: a count, then each report with the English of each key it matched. */
export function reviewText(
  reports: readonly StoredReport[],
  englishOf: (key: string) => string | undefined,
): string {
  if (reports.length === 0) return 'No reports waiting.\n';
  const count =
    reports.length === 1
      ? '1 report waiting.'
      : `${String(reports.length)} reports waiting.`;
  return [
    count,
    '',
    ...reports.flatMap((report) => reportBlock(report, englishOf)),
  ].join('\n');
}

/** The real `cf`. A failure throws, its own error already on stderr. */
const cfCli: Cf = (args) =>
  execFileSync('npx', ['--no', 'cf', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [databaseId = ''] = process.argv.slice(2);
  const reports = readReports(cfCli, databaseId);
  process.stdout.write(reviewText(reports, (key) => englishAt(COPY.en, key)));
}
