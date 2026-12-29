import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createWorkerServer } from '../../../../tests/support/create-covered-server';
import {
  type StoredReport,
  storeUncounted,
  tableColumns,
} from '../../worker/report-store';

/**
 * The reports store (#855 AC2) on the real local D1 of the real `cf` build of
 * the dev site, its tables made by the migrations: what the health check
 * reads, and a report stored with the limits off. The SQL is shyden.co.uk's
 * (its src/lib/report-store.ts).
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

beforeEach(async () => {
  await db.batch([
    db.prepare('DELETE FROM reports'),
    db.prepare('DELETE FROM report_counts'),
  ]);
});

const report = (id: string, receivedAt: string): StoredReport => ({
  id,
  receivedAt,
  locale: 'id',
  page: 'home',
  quote: 'Mainkan gratis',
  suggestion: 'Main gratis',
  note: 'shorter',
  keys: ['home.cta', 'home.cta.short'],
});

describe('tableColumns (#855 AC2)', () => {
  it('reads both tables’ column names from SQLite, reports first', async () => {
    expect(await tableColumns(db)).toEqual([
      ...[
        'id',
        'received_at',
        'locale',
        'page',
        'quote',
        'keys',
        'suggestion',
        'note',
      ].map((name) => ({ tbl: 'reports', name })),
      ...['day', 'counter', 'count'].map((name) => ({
        tbl: 'report_counts',
        name,
      })),
    ]);
  });
});

describe('storeUncounted (#855 AC2)', () => {
  it('stores the report as given, its keys as a JSON array, and counts nothing', async () => {
    expect(
      await storeUncounted(
        db,
        report('a1', '2026-12-29T08:00:00.000Z'),
        '2026-12-29',
      ),
    ).toBe('sent');
    expect((await db.prepare('SELECT * FROM reports').all()).results).toEqual([
      {
        id: 'a1',
        received_at: '2026-12-29T08:00:00.000Z',
        locale: 'id',
        page: 'home',
        quote: 'Mainkan gratis',
        keys: '["home.cta","home.cta.short"]',
        suggestion: 'Main gratis',
        note: 'shorter',
      },
    ]);
    expect(
      (await db.prepare('SELECT * FROM report_counts').all()).results,
    ).toEqual([]);
  });

  it('keeps only today’s counts', async () => {
    await db.batch([
      db.prepare(
        "INSERT INTO report_counts (day, counter, count) VALUES ('2026-12-28', 'all', 7), ('2026-12-29', 'all', 3)",
      ),
    ]);
    await storeUncounted(
      db,
      report('b1', '2026-12-29T08:00:00.000Z'),
      '2026-12-29',
    );
    expect(
      (await db.prepare('SELECT day, counter, count FROM report_counts').all())
        .results,
    ).toEqual([{ day: '2026-12-29', counter: 'all', count: 3 }]);
  });

  it('deletes reports received before the day a year back, and keeps that day’s', async () => {
    await db.batch(
      [
        ['old', '2025-12-28T23:59:59.999Z'],
        ['kept', '2025-12-29T00:00:00.000Z'],
      ].map(([id, at]) =>
        db
          .prepare(
            "INSERT INTO reports (id, received_at, locale, page, quote, keys) VALUES (?1, ?2, 'en', 'home', 'x', '[\"k\"]')",
          )
          .bind(id, at),
      ),
    );
    await storeUncounted(
      db,
      report('new', '2026-12-29T08:00:00.000Z'),
      '2026-12-29',
    );
    expect(
      (await db.prepare('SELECT id FROM reports ORDER BY id').all()).results,
    ).toEqual([{ id: 'kept' }, { id: 'new' }]);
  });

  it('stores nothing when the report breaks a table rule', async () => {
    await expect(
      storeUncounted(
        db,
        { ...report('c1', '2026-12-29T08:00:00.000Z'), quote: '' },
        '2026-12-29',
      ),
    ).rejects.toThrow(/CHECK constraint failed/);
    expect((await db.prepare('SELECT id FROM reports').all()).results).toEqual(
      [],
    );
  });
});
