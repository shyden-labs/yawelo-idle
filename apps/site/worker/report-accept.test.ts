import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Report } from './report';
import { counterKey } from './report-limits';

vi.mock('./report-store', () => ({ storeCounted: vi.fn() }));

const { storeCounted } = await import('./report-store');
const { acceptReport, DEFAULT_LIMITS } = await import('./report-accept');

const stored = vi.mocked(storeCounted);
/** A stand-in the mocked store only passes along, never calls. */
const db: D1Database = Object.create(null) as D1Database;
const report: Report = {
  locale: 'id',
  page: 'api-docs',
  quote: 'Dokumentasi API',
  suggestion: 'Dokumentasi antarmuka',
  note: '',
  keys: ['title'],
};
/** 2026-12-30 23:59:59.999 UTC. */
const NOW = Date.UTC(2026, 11, 30, 23, 59, 59, 999);
const SECRET = 'a test secret, not a real one';

/**
 * The endpoint's store, wired (#855 AC3, Shyden 2026-12-30: "hashed
 * per-address count"): every report is counted against the day's total and
 * its connection's HMAC key, under limits set by the environment.
 */
describe('acceptReport', () => {
  beforeEach(() => {
    stored.mockReset();
    stored.mockResolvedValue('sent');
  });

  it('defaults to 50 reports a day and 5 from one connection', () => {
    expect(DEFAULT_LIMITS).toEqual({ total: 50, connection: 5 });
  });

  it('counts under the default limits when the environment sets none', async () => {
    const accept = acceptReport(
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      '203.0.113.7',
      () => NOW,
    );
    await accept(report);
    expect(stored.mock.calls[0]?.[3]).toEqual({ total: 50, connection: 5 });
  });

  it('counts under the limits the environment sets', async () => {
    const accept = acceptReport(
      {
        REPORTS: db,
        REPORT_COUNTER_SECRET: SECRET,
        REPORT_DAILY_LIMIT: '7',
        REPORT_CONNECTION_LIMIT: '2',
      },
      '203.0.113.7',
      () => NOW,
    );
    await accept(report);
    expect(stored.mock.calls[0]?.[3]).toEqual({ total: 7, connection: 2 });
  });

  it('keys the count by the HMAC of the UTC day and the connection, never the address', async () => {
    const accept = acceptReport(
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      '2001:db8:1:2:aaaa::1',
      () => NOW,
    );
    await accept(report);
    const [givenDb, , day, , counter] = stored.mock.calls[0] ?? [];
    expect(givenDb).toBe(db);
    expect(day).toBe('2026-12-30');
    expect(counter).toBe(
      await counterKey(SECRET, '2026-12-30', '2001:db8:1:2::/64'),
    );
    expect(JSON.stringify(stored.mock.calls[0])).not.toContain('2001:db8');
  });

  it('stores the report with a fresh id and the time it arrived', async () => {
    const accept = acceptReport(
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      '203.0.113.7',
      () => NOW,
    );
    await accept(report);
    const row = stored.mock.calls[0]?.[1];
    expect(row).toMatchObject(report);
    expect(row?.receivedAt).toBe('2026-12-30T23:59:59.999Z');
    expect(row?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('reads the clock when the report is stored, not when the request began', async () => {
    let clock = NOW;
    const accept = acceptReport(
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      '203.0.113.7',
      () => clock,
    );
    clock = NOW + 1;
    await accept(report);
    const [, row, day] = stored.mock.calls[0] ?? [];
    expect(day).toBe('2026-12-31');
    expect(row?.receivedAt).toBe('2026-12-31T00:00:00.000Z');
  });

  it.each(['sent', 'form-full', 'connection-full'] as const)(
    'answers what the store did: %s',
    async (outcome) => {
      stored.mockResolvedValue(outcome);
      const accept = acceptReport(
        { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
        '203.0.113.7',
        () => NOW,
      );
      await expect(accept(report)).resolves.toBe(outcome);
    },
  );

  it.each([
    ['no counter secret', { REPORTS: db }, '203.0.113.7'],
    [
      'an empty counter secret',
      { REPORTS: db, REPORT_COUNTER_SECRET: '' },
      '203.0.113.7',
    ],
    [
      'no connection address',
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      null,
    ],
    [
      'a garbled connection address',
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET },
      '203.0.113',
    ],
    [
      'a daily limit that is not a whole number',
      { REPORTS: db, REPORT_COUNTER_SECRET: SECRET, REPORT_DAILY_LIMIT: '5.5' },
      '203.0.113.7',
    ],
    [
      'a connection limit of 0',
      {
        REPORTS: db,
        REPORT_COUNTER_SECRET: SECRET,
        REPORT_CONNECTION_LIMIT: '0',
      },
      '203.0.113.7',
    ],
  ])(
    'refuses to store with %s, naming it, so the form says it failed',
    async (_case, env, header) => {
      const accept = acceptReport(env, header, () => NOW);
      await expect(accept(report)).rejects.toThrow(/REPORT|connection/);
      expect(stored).not.toHaveBeenCalled();
    },
  );
});
