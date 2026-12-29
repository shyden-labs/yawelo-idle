import { describe, expect, it } from 'vitest';
import {
  COUNT_COLUMNS,
  handleHealth,
  REPORT_COLUMNS,
  SECRET_MIN_LENGTH,
  type HealthDeps,
  type TableColumn,
} from './report-health';

/**
 * The report form's health check (#855 AC1), held to shyden.co.uk's rules as
 * its session read them from source on 2026-12-29.
 */
const URL_ = 'https://dev.yaweloidle.com/api/report/health';

const ALL_COLUMNS: TableColumn[] = [
  ...REPORT_COLUMNS.map((name) => ({ tbl: 'reports', name })),
  ...COUNT_COLUMNS.map((name) => ({ tbl: 'report_counts', name })),
];

interface Probe {
  deps: HealthDeps;
  lines: string[];
  reads: number;
}

function probe(over: Partial<HealthDeps> = {}): Probe {
  const p: Probe = { lines: [], reads: 0, deps: undefined as never };
  p.deps = {
    hasDatabase: true,
    limits: 'on',
    secret: 's'.repeat(SECRET_MIN_LENGTH),
    columns: () => {
      p.reads += 1;
      return Promise.resolve(ALL_COLUMNS);
    },
    log: (line) => p.lines.push(line),
    ...over,
  };
  return p;
}

const get = (): Request => new Request(URL_);

function expectCommonHeaders(response: Response): void {
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
}

describe('handleHealth', () => {
  it.each([['POST'], ['HEAD'], ['OPTIONS'], ['PUT']])(
    'answers %s with a bare 405 and Allow: GET',
    async (method) => {
      const p = probe();
      const response = await handleHealth(
        new Request(URL_, { method }),
        p.deps,
      );
      expect(response.status).toBe(405);
      expect(response.headers.get('Allow')).toBe('GET');
      expectCommonHeaders(response);
      expect(await response.text()).toBe('');
      expect(p.reads).toBe(0);
    },
  );

  it('answers a healthy store with 200 {"ok":true} and logs nothing', async () => {
    const p = probe();
    const response = await handleHealth(get(), p.deps);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'application/json; charset=utf-8',
    );
    expectCommonHeaders(response);
    expect(await response.text()).toBe('{"ok":true}');
    expect(p.lines).toEqual([]);
  });

  it('takes the columns in any order', async () => {
    const p = probe({
      columns: () => Promise.resolve([...ALL_COLUMNS].reverse()),
    });
    expect((await handleHealth(get(), p.deps)).status).toBe(200);
  });

  it('takes no secret while the limits are off', async () => {
    const p = probe({ limits: 'off', secret: undefined });
    expect((await handleHealth(get(), p.deps)).status).toBe(200);
  });

  it.each([
    ['a missing binding', { hasDatabase: false }, 'binding-missing'],
    [
      'limits that are not valid',
      { limits: 'invalid' as const },
      'limits-invalid',
    ],
    ['limits on with no secret', { secret: undefined }, 'secret-missing'],
    [
      'limits on with a secret one character short',
      { secret: 's'.repeat(SECRET_MIN_LENGTH - 1) },
      'secret-missing',
    ],
    [
      'a database that throws',
      { columns: () => Promise.reject(new Error('D1 down')) },
      'database',
    ],
    [
      'reports missing a column',
      {
        columns: () =>
          Promise.resolve(ALL_COLUMNS.filter((c) => c.name !== 'note')),
      },
      'the reports table does not match the migration',
    ],
    [
      'reports with an extra column',
      {
        columns: () =>
          Promise.resolve([...ALL_COLUMNS, { tbl: 'reports', name: 'ip' }]),
      },
      'the reports table does not match the migration',
    ],
    [
      'report_counts missing a column',
      {
        columns: () =>
          Promise.resolve(ALL_COLUMNS.filter((c) => c.name !== 'count')),
      },
      'the report_counts table does not match the migration',
    ],
    [
      'report_counts with a column renamed',
      {
        columns: () =>
          Promise.resolve(
            ALL_COLUMNS.map((c) =>
              c.name === 'day' ? { ...c, name: 'date' } : c,
            ),
          ),
      },
      'the report_counts table does not match the migration',
    ],
  ])(
    'answers %s with 503 {"ok":false}, the reason only in the log',
    async (_why, over, kind) => {
      const p = probe(over);
      const response = await handleHealth(get(), p.deps);
      expect(response.status).toBe(503);
      expect(response.headers.get('Content-Type')).toBe(
        'application/json; charset=utf-8',
      );
      expectCommonHeaders(response);
      expect(await response.text()).toBe('{"ok":false}');
      expect(p.lines).toEqual([`report health: ${kind}`]);
    },
  );

  it('reads no table before the binding and limits are checked', async () => {
    const p = probe({ hasDatabase: false });
    await handleHealth(get(), p.deps);
    expect(p.reads).toBe(0);
    const q = probe({ limits: 'invalid' });
    await handleHealth(get(), q.deps);
    expect(q.reads).toBe(0);
  });
});
