import { describe, expect, it } from 'vitest';
import { privateJudge } from '../api/judge';
import { handleReport, MAX_BODY_BYTES, type ReportDeps } from './report';
import {
  COUNT_COLUMNS,
  handleHealth,
  REPORT_COLUMNS,
  type HealthDeps,
  type TableColumn,
} from './report-health';

/**
 * The translation-report endpoints judged against the private spec (#855
 * AC6, the #589 pattern): every answer `handleReport` and `handleHealth`
 * can give, in-process, must be one the spec documents, headers and body
 * included.
 */
/** What storing a report can answer. */
type Accepted = Awaited<ReturnType<ReportDeps['accept']>>;

const ORIGIN = 'https://dev.yaweloidle.com';
const REPORT_PATH = '/api/report';
const HEALTH_PATH = '/api/report/health';

function deps(outcome: Accepted | 'throw' = 'sent'): ReportDeps {
  return {
    locales: ['id'],
    pages: ['home'],
    strings: () => [
      {
        key: 'hero.title',
        display: 'Belajar sambil bermain',
        runs: ['Belajar sambil bermain'],
      },
    ],
    pathOf: (_page, locale) => `/${locale}/`,
    idStem: (page, locale) => `report-${locale}-${page}`,
    accept: () =>
      outcome === 'throw'
        ? Promise.reject(new Error('database down'))
        : Promise.resolve(outcome),
  };
}

const FOUND = { locale: 'id', page: 'home', quote: 'Belajar sambil bermain' };

function post(
  fields: Record<string, string>,
  init: {
    json?: boolean;
    origin?: string;
    type?: string;
    length?: string;
  } = {},
): Request {
  const headers = new Headers({
    Origin: init.origin ?? ORIGIN,
    'Content-Type': init.type ?? 'application/x-www-form-urlencoded',
  });
  if (init.json === true) headers.set('Accept', 'application/json');
  if (init.length !== undefined) headers.set('Content-Length', init.length);
  return new Request(`${ORIGIN}${REPORT_PATH}`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(fields).toString(),
  });
}

interface ReportCase {
  name: string;
  request: () => Request;
  outcome?: Accepted | 'throw';
  status: number;
}

const REPORT_CASES: readonly ReportCase[] = [
  {
    name: 'a sent report, as JSON',
    request: () => post(FOUND, { json: true }),
    status: 200,
  },
  {
    name: 'a sent report, from the form',
    request: () => post(FOUND),
    status: 303,
  },
  {
    name: 'an unknown page, as JSON',
    request: () => post({ ...FOUND, page: 'nowhere' }, { json: true }),
    status: 400,
  },
  {
    name: 'an unknown page, from the form',
    request: () => post({ ...FOUND, page: 'nowhere' }),
    status: 400,
  },
  {
    name: 'an empty quote, as JSON',
    request: () => post({ ...FOUND, quote: '' }, { json: true }),
    status: 400,
  },
  {
    name: 'a quote the page does not show, as JSON',
    request: () => post({ ...FOUND, quote: 'Tidak ada' }, { json: true }),
    status: 422,
  },
  {
    name: "the day's reports used up, as JSON",
    request: () => post(FOUND, { json: true }),
    outcome: 'form-full',
    status: 429,
  },
  {
    name: "the connection's reports used up, as JSON",
    request: () => post(FOUND, { json: true }),
    outcome: 'connection-full',
    status: 429,
  },
  {
    name: 'a storage failure, as JSON',
    request: () => post(FOUND, { json: true }),
    outcome: 'throw',
    status: 503,
  },
  {
    name: 'another origin',
    request: () => post(FOUND, { origin: 'https://example.com' }),
    status: 403,
  },
  {
    name: 'a body that is not form encoded',
    request: () => post(FOUND, { type: 'application/json' }),
    status: 415,
  },
  {
    name: 'a declared length over the cap',
    request: () => post(FOUND, { length: String(MAX_BODY_BYTES + 1) }),
    status: 413,
  },
  {
    name: 'a method other than POST',
    request: () => new Request(`${ORIGIN}${REPORT_PATH}`, { method: 'GET' }),
    status: 405,
  },
];

describe('POST /api/report, judged against the private spec (#855 AC6)', () => {
  it.each(REPORT_CASES)('$name answers $status as the spec says', async (c) => {
    const response = await handleReport(c.request(), deps(c.outcome));
    expect(response.status).toBe(c.status);
    expect(await privateJudge.judged(REPORT_PATH, 'post', response)).toEqual(
      [],
    );
  });
});

const COLUMNS: readonly TableColumn[] = [
  ...REPORT_COLUMNS.map((name) => ({ tbl: 'reports', name })),
  ...COUNT_COLUMNS.map((name) => ({ tbl: 'report_counts', name })),
];

function health(hasDatabase: boolean): HealthDeps {
  return {
    hasDatabase,
    limits: 'off',
    secret: undefined,
    columns: () => Promise.resolve(COLUMNS),
    log: () => undefined,
  };
}

const HEALTH_CASES = [
  { name: 'a healthy store', method: 'GET', hasDatabase: true, status: 200 },
  {
    name: 'a missing database',
    method: 'GET',
    hasDatabase: false,
    status: 503,
  },
  {
    name: 'a method other than GET',
    method: 'POST',
    hasDatabase: true,
    status: 405,
  },
] as const;

describe('GET /api/report/health, judged against the private spec (#855 AC6)', () => {
  it.each(HEALTH_CASES)('$name answers $status as the spec says', async (c) => {
    const response = await handleHealth(
      new Request(`${ORIGIN}${HEALTH_PATH}`, { method: c.method }),
      health(c.hasDatabase),
    );
    expect(response.status).toBe(c.status);
    expect(await privateJudge.judged(HEALTH_PATH, 'get', response)).toEqual([]);
  });
});
