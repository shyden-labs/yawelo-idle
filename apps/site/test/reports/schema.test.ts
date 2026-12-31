import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createWorkerServer } from '../../../../tests/support/create-covered-server';

/**
 * The translation-mistake reports' tables (#855 AC2): the migrations in
 * ../migrations, applied in order by Cloudflare's own migration runner to the
 * real local D1 of the real `cf` build of the dev site, and the schema read
 * back from SQLite itself. The figures are shyden.co.uk's migrations, word
 * for word (its 0001_reports.sql and 0002_report_counts.sql).
 */
const server = createWorkerServer(
  { worker: 'apps/site@dev' },
  // The real game Worker, the service the GAME binding names.
  { worker: 'apps/web@dev' },
);

let db: D1Database;

beforeAll(async () => {
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('REPORTS', {
    dir: new URL('../../migrations', import.meta.url).pathname,
  });
  db = (await worker.getEnv<{ REPORTS: D1Database }>()).REPORTS;
});

afterAll(async () => {
  await server.close();
});

interface Column {
  readonly name: string;
  readonly type: string;
  readonly notnull: number;
  readonly dflt_value: string | null;
  readonly pk: number;
}

const rows = async <T>(sql: string, ...bind: unknown[]): Promise<T[]> =>
  (
    await db
      .prepare(sql)
      .bind(...bind)
      .all<T>()
  ).results;

const columnsOf = (table: string) =>
  rows<Column>(
    'SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?) ORDER BY cid',
    table,
  );

const indexesOf = (table: string) =>
  rows<{ origin: string }>(
    'SELECT origin FROM pragma_index_list(?) ORDER BY name',
    table,
  );

const col = (
  name: string,
  type: string,
  pk = 0,
  dflt_value: string | null = null,
): Column => ({ name, type, notnull: 1, dflt_value, pk });

/**
 * What the table does with a row: stores it, refuses it by one of its own
 * rules, or fails some other way, named, so a missing table is never read as
 * either.
 */
const outcome = async (sql: string, ...bind: unknown[]): Promise<string> => {
  try {
    await db
      .prepare(sql)
      .bind(...bind)
      .run();
    return 'stored';
  } catch (error) {
    return String(error).includes('CHECK constraint failed')
      ? 'refused'
      : String(error);
  }
};

const REPORT =
  'INSERT INTO reports (id, received_at, locale, page, quote, keys, suggestion, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
const report = (id: string, quote: string, suggestion = '', note = '') => [
  id,
  '2026-12-29T08:00:00.000Z',
  'id',
  'about',
  quote,
  '[]',
  suggestion,
  note,
];

describe('the report migrations create exactly these tables (#855 AC2)', () => {
  it('and no others', async () => {
    const tables = await rows<{ name: string }>(
      `SELECT name FROM sqlite_schema WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'
         AND name <> 'd1_migrations'
       ORDER BY name`,
    );
    expect(tables.map((t) => t.name)).toEqual(['report_counts', 'reports']);
  });

  it('reports: no address, user agent, name or email column, keyed by its id alone', async () => {
    expect
      .soft(await columnsOf('reports'))
      .toEqual([
        col('id', 'TEXT', 1),
        col('received_at', 'TEXT'),
        col('locale', 'TEXT'),
        col('page', 'TEXT'),
        col('quote', 'TEXT'),
        col('keys', 'TEXT'),
        col('suggestion', 'TEXT', 0, "''"),
        col('note', 'TEXT', 0, "''"),
      ]);
    expect.soft(await indexesOf('reports')).toEqual([{ origin: 'pk' }]);
  });

  it('report_counts: one count a day for each counter, keyed by both', async () => {
    expect
      .soft(await columnsOf('report_counts'))
      .toEqual([
        col('day', 'TEXT', 1),
        col('counter', 'TEXT', 2),
        col('count', 'INTEGER'),
      ]);
    expect.soft(await indexesOf('report_counts')).toEqual([{ origin: 'pk' }]);
  });
});

describe('the reports table’s own rules (#855 AC2)', () => {
  it('takes a quote of 1 to 1000 characters and a suggestion and note of up to 1000', async () => {
    const at = 'x'.repeat(1000);
    expect.soft(await outcome(REPORT, ...report('a', 'x'))).toBe('stored');
    expect
      .soft(await outcome(REPORT, ...report('b', at, at, at)))
      .toBe('stored');
  });

  it.each([
    ['an empty quote', report('c', '')],
    ['a quote of 1001 characters', report('d', 'x'.repeat(1001))],
    ['a suggestion of 1001 characters', report('e', 'x', 'x'.repeat(1001))],
    ['a note of 1001 characters', report('f', 'x', '', 'x'.repeat(1001))],
  ])('refuses %s', async (_case, values) => {
    expect(await outcome(REPORT, ...values)).toBe('refused');
  });
});

describe('the report_counts table’s own rules (#855 AC2)', () => {
  const COUNT =
    'INSERT INTO report_counts (day, counter, count) VALUES (?, ?, ?)';

  it('takes a count of 1', async () => {
    expect(await outcome(COUNT, '2026-12-29', 'all', 1)).toBe('stored');
  });

  it('refuses a count of 0', async () => {
    expect(await outcome(COUNT, '2026-12-29', 'zero', 0)).toBe('refused');
  });
});
