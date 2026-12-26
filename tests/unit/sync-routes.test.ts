import { createLocalJWKSet, SignJWT } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DOOR_CLIENT_HEADER,
  DOOR_SECRET_HEADER,
} from '../../apps/door/worker/door';
import type { Equal } from '../../apps/door/worker/origin';
import type { Counts } from '../../apps/sync-worker/src/limit';
import {
  ROUTES,
  route,
  type RouteOptions,
  type SyncEnv,
} from '../../apps/sync-worker/src/routes';
import { ACCESS_HEADER } from '../../apps/sync-worker/src/staff';
import { memoryCounts } from './memory-counts';
import { staffTestKey } from './staff-test-key';

/**
 * Every route the sync Worker serves is in one table, each with its input
 * checks and its request limit (#164 AC3; spec §12.9), and the router serves
 * nothing the table does not list.
 */
const PATHS = [
  '/health',
  '/v1/content-reports',
  '/v1/content-reports/health',
  '/v1/devices',
  '/v1/staff/content-reports',
  '/v1/staff/content-reports/:id/resolve',
] as const;

const STAFF_PATHS = PATHS.filter((path) => path.startsWith('/v1/staff/'));

/** A D1 statement that answers every query, so a route can run in Node. */
const statement: ReturnType<SyncEnv['DB']['prepare']> = {
  bind: () => statement,
  run: () => Promise.resolve({}),
  all: () => Promise.resolve({ results: [] }),
  first: () => Promise.resolve(null),
};

const DOOR_SECRET = 'the-dev-door-secret';

const env: SyncEnv = {
  COMMIT: 'test',
  SIGNUPS: 'open',
  RATE_KEY: 'the-rate-key',
  DOOR_SECRET,
  ACCESS_TEAM: 'https://staff-test.cloudflareaccess.com',
  ACCESS_AUD: 'the-staff-app',
  DB: { prepare: () => statement, batch: () => Promise.resolve([]) },
};

/** The team's keys and a token Access would give staff, made by this test. */
let staffKeys: NonNullable<RouteOptions['staffKeys']>;
let staffToken: string;
beforeAll(async () => {
  // A fixed key, never generated: generation's time varies at random (#1309).
  const { keys, privateKey } = await staffTestKey();
  staffKeys = createLocalJWKSet(keys);
  staffToken = await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer('https://staff-test.cloudflareaccess.com')
    .setAudience('the-staff-app')
    .setExpirationTime('5m')
    .sign(privateKey);
});

/** A plain byte comparison standing in for the runtime's constant-time one. */
const sameBytes: Equal = (a, b) => {
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  return (
    left.length === right.length && left.every((byte, i) => byte === right[i])
  );
};

/** 2026-11-19 00:00:30 UTC: 30 s into a minute, 30 s into an hour. */
const NOW = Date.UTC(2026, 10, 19, 0, 0, 30);

const send = (
  path: string,
  {
    method = 'GET',
    body,
    headers = {
      'cf-connecting-ip': '203.0.113.7',
      [ACCESS_HEADER]: staffToken,
    },
    counts = memoryCounts(),
    withEnv = env,
  }: {
    method?: string;
    body?: string;
    headers?: Record<string, string>;
    counts?: Counts;
    withEnv?: SyncEnv;
  } = {},
) =>
  route(
    new Request(`https://sync.test${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body }),
    }),
    withEnv,
    { counts, now: () => NOW, equal: sameBytes, staffKeys },
  );

const fetchRoute = (path: string, method = 'GET', body?: string) =>
  send(path, { method, ...(body === undefined ? {} : { body }) });

/** A request `path` accepts: its own method, and `{}` for a body it reads. */
/** A content report the route accepts (#52). */
const REPORT = JSON.stringify({
  course: 'en-id',
  kind: 'lexicon',
  itemId: 'lex.a',
  problem: 'other',
  appVersion: '0.1.0',
  contentVersion: 'c1',
  installId: 'install-a',
  website: '',
});

/** A request each route accepts, and the status it answers it with. */
const ACCEPTED: Readonly<
  Record<
    (typeof PATHS)[number],
    { request: { method: string; body?: string }; status: number }
  >
> = {
  '/health': { request: { method: 'GET' }, status: 200 },
  '/v1/content-reports': {
    request: { method: 'POST', body: REPORT },
    status: 201,
  },
  '/v1/content-reports/health': { request: { method: 'GET' }, status: 200 },
  '/v1/devices': { request: { method: 'POST', body: '{}' }, status: 201 },
  '/v1/staff/content-reports': { request: { method: 'GET' }, status: 200 },
  // The stand-in D1 holds no report, so there is none to resolve.
  '/v1/staff/content-reports/:id/resolve': {
    request: {
      method: 'POST',
      body: JSON.stringify({ outcome: 'accepted', reason: 'Corrected.' }),
    },
    status: 404,
  },
};

const accepted = (path: (typeof PATHS)[number]) => ACCEPTED[path].request;

describe('the sync route table (#164 AC3)', () => {
  it('lists exactly the routes the Worker serves', () => {
    expect(Object.keys(ROUTES).sort()).toEqual([...PATHS]);
  });

  it.each(PATHS)(
    '%s has a request limit of whole, positive numbers',
    (path) => {
      const { limit } = ROUTES[path];
      expect([
        Number.isInteger(limit.requests) && limit.requests > 0,
        Number.isInteger(limit.perSeconds) && limit.perSeconds > 0,
      ]).toEqual([true, true]);
    },
  );

  it.each(PATHS)(
    '%s says whether it serves or refuses a request it could not count',
    (path) => {
      expect(['serve', 'refuse']).toContain(ROUTES[path].whenUncounted);
    },
  );

  it('serves only /health uncounted: every route that changes state refuses', () => {
    expect(
      PATHS.filter((path) => ROUTES[path].whenUncounted === 'serve'),
    ).toEqual(['/health']);
  });

  it.each(PATHS)(
    '%s refuses an unknown query parameter with 422',
    async (path) => {
      const { method } = ROUTES[path];
      const response = await fetchRoute(
        `${path}?debug=1`,
        method,
        method === 'POST' ? '{}' : undefined,
      );
      expect([response.status, await response.json()]).toEqual([
        422,
        { error: 'invalid_field', field: 'debug' },
      ]);
    },
  );

  it.each(PATHS)(
    '%s answers another method with 405, naming its own',
    async (path) => {
      const { method } = ROUTES[path];
      const other = method === 'GET' ? 'POST' : 'GET';
      const response = await fetchRoute(path, other);
      expect([response.status, response.headers.get('allow')]).toEqual([
        405,
        method,
      ]);
    },
  );

  it('answers a path the table does not list with 404', async () => {
    expect((await fetchRoute('/v1/unlisted')).status).toBe(404);
  });

  it('serves /health through the table', async () => {
    expect((await fetchRoute('/health')).status).toBe(200);
  });

  it('serves /v1/content-reports through the table', async () => {
    expect(
      (await fetchRoute('/v1/content-reports', 'POST', REPORT)).status,
    ).toBe(201);
  });

  it('serves /v1/content-reports/health through the table', async () => {
    const response = await fetchRoute('/v1/content-reports/health');
    expect([response.status, await response.json()]).toEqual([
      200,
      { ok: true },
    ]);
  });

  it('serves /v1/devices through the table', async () => {
    expect((await fetchRoute('/v1/devices', 'POST', '{}')).status).toBe(201);
  });
});

describe('the staff routes (#52 AC5)', () => {
  it('are the only ones marked for staff', () => {
    expect(PATHS.filter((path) => ROUTES[path].staff === true)).toEqual(
      STAFF_PATHS,
    );
  });

  it.each(STAFF_PATHS)(
    '%s answers 401 without an Access token, reading nothing from D1',
    async (path) => {
      const prepare = vi.fn(() => statement);
      const response = await send(path, {
        ...accepted(path),
        headers: { 'cf-connecting-ip': '203.0.113.7' },
        withEnv: { ...env, DB: { ...env.DB, prepare } },
      });
      expect([
        response.status,
        await response.json(),
        prepare.mock.calls,
      ]).toEqual([401, { error: 'unauthorised' }, []]);
    },
  );

  it.each(['ACCESS_TEAM', 'ACCESS_AUD'] as const)(
    'answer 500 naming %s when the config leaves it empty, letting nobody in',
    async (name) => {
      const response = await send('/v1/staff/content-reports', {
        withEnv: { ...env, [name]: '' },
      });
      expect([response.status, await response.json()]).toEqual([
        500,
        { error: 'not_configured', missing: name },
      ]);
    },
  );

  it.each([
    ['outcome', { outcome: 'deleted', reason: 'x' }],
    ['reason', { outcome: 'accepted', reason: '' }],
    ['reason', { outcome: 'accepted', reason: 'x'.repeat(1_001) }],
    ['by', { outcome: 'accepted', reason: 'x', by: 'me' }],
  ])('refuse a resolution with a wrong %s: 422', async (field, body) => {
    const response = await send('/v1/staff/content-reports/r1/resolve', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    expect([response.status, await response.json()]).toEqual([
      422,
      { error: 'invalid_field', field },
    ]);
  });

  it('count every report’s resolution against one limit', async () => {
    const counts = memoryCounts();
    const { requests } = ROUTES['/v1/staff/content-reports/:id/resolve'].limit;
    const resolve = (id: string) =>
      send(`/v1/staff/content-reports/${id}/resolve`, {
        ...accepted('/v1/staff/content-reports/:id/resolve'),
        counts,
      });
    // one scenario: one network resolves a different report each time
    for (let sent = 0; sent < requests; sent += 1)
      await resolve(`r${String(sent)}`);
    expect((await resolve('another')).status).toBe(429);
  });

  it.each([
    '/v1/staff/content-reports//resolve',
    '/v1/staff/content-reports/a/b/resolve',
    '/v1/staff/content-reports/a',
  ])('do not serve %s', async (path) => {
    expect((await send(path, { method: 'POST' })).status).toBe(404);
  });
});

describe('the request limits (#164 AC2)', () => {
  it.each(PATHS)(
    '%s accepts its limit’s last request and answers the next with 429 and the wait',
    async (path) => {
      const counts = memoryCounts();
      const { requests } = ROUTES[path].limit;
      const statuses = [];
      // one scenario: one network sends one more request than its limit
      for (let sent = 0; sent <= requests; sent += 1)
        statuses.push((await send(path, { ...accepted(path), counts })).status);
      const refused = await send(path, { ...accepted(path), counts });
      expect([
        statuses.at(-2),
        statuses.at(-1),
        refused.headers.get('retry-after'),
        refused.headers.get('cache-control'),
        await refused.json(),
      ]).toEqual([
        ACCEPTED[path].status,
        429,
        String(ROUTES[path].limit.perSeconds - 30),
        'no-store',
        { error: 'too_many_requests' },
      ]);
    },
  );

  it('refuses the 51st content report of a day from one network, whatever install id each names (#1086)', async () => {
    const counts = memoryCounts();
    const statuses: number[] = [];
    let last: Response | undefined;
    // one scenario: one network rotating its install id on every report
    for (let n = 0; n <= 50; n += 1) {
      last = await send('/v1/content-reports', {
        method: 'POST',
        body: JSON.stringify({
          ...(JSON.parse(REPORT) as Record<string, string>),
          installId: `install-${String(n)}`,
          itemId: `lex.${String(n)}`,
        }),
        counts,
      });
      statuses.push(last.status);
    }
    expect([
      statuses.at(-2),
      statuses.at(-1),
      last?.headers.get('retry-after'),
    ]).toEqual([201, 429, String(24 * 60 * 60 - 30)]);
  });

  it('counts every address in one network together', async () => {
    const counts = memoryCounts();
    // one scenario: two addresses in one /24 share /health's 60
    for (let sent = 0; sent < 60; sent += 1)
      await send('/health', {
        counts,
        headers: { 'cf-connecting-ip': `203.0.113.${String(sent % 2)}` },
      });
    expect((await send('/health', { counts })).status).toBe(429);
  });

  it('counts another network on its own', async () => {
    const counts = memoryCounts();
    // one scenario: one network uses /health's 60, then another asks
    for (let sent = 0; sent < 60; sent += 1) await send('/health', { counts });
    expect(
      (
        await send('/health', {
          counts,
          headers: { 'cf-connecting-ip': '198.51.100.7' },
        })
      ).status,
    ).toBe(200);
  });

  it('counts by the address the door names, its secret matching', async () => {
    const counts = memoryCounts();
    const throughDoor = (client: string) => ({
      'cf-connecting-ip': '2a06:98c0:3600::103',
      [DOOR_SECRET_HEADER]: DOOR_SECRET,
      [DOOR_CLIENT_HEADER]: client,
    });
    // one scenario: one player uses /health's 60 through the door, then another asks
    for (let sent = 0; sent < 60; sent += 1)
      await send('/health', { counts, headers: throughDoor('203.0.113.7') });
    expect(
      (await send('/health', { counts, headers: throughDoor('198.51.100.7') }))
        .status,
    ).toBe(200);
  });

  it('counts by Cloudflare’s address when a named one comes without the secret', async () => {
    const counts = memoryCounts();
    const forged = (client: string) => ({
      'cf-connecting-ip': '203.0.113.7',
      [DOOR_CLIENT_HEADER]: client,
    });
    // one scenario: one caller names a new address on each request
    for (let sent = 0; sent < 60; sent += 1)
      await send('/health', {
        counts,
        headers: forged(`198.51.100.${String(sent)}`),
      });
    expect(
      (await send('/health', { counts, headers: forged('192.0.2.1') })).status,
    ).toBe(429);
  });

  it('keeps a keyed hash, never the address or its network', async () => {
    const counts = memoryCounts();
    await send('/health', { counts });
    expect(counts.keys).toEqual([expect.stringMatching(/^[\da-f]{64}$/)]);
  });

  it('gives one network the same key each time and another a different one', async () => {
    const counts = memoryCounts();
    await send('/health', {
      counts,
      headers: { 'cf-connecting-ip': '203.0.113.7' },
    });
    await send('/health', {
      counts,
      headers: { 'cf-connecting-ip': '203.0.113.9' },
    });
    await send('/health', {
      counts,
      headers: { 'cf-connecting-ip': '198.51.100.7' },
    });
    const [first, second, third] = counts.keys;
    expect([first === second, first === third]).toEqual([true, false]);
  });

  it('counts a request whose query it then refuses', async () => {
    const counts = memoryCounts();
    await send('/health?debug=1', { counts });
    expect(counts.keys).toHaveLength(1);
  });

  it('counts nothing for a path the table does not list', async () => {
    const counts = memoryCounts();
    await send('/v1/unlisted', { counts });
    expect(counts.keys).toHaveLength(0);
  });

  it('answers 500 naming RATE_KEY when the deploy left it unset, counting nothing', async () => {
    const counts = memoryCounts();
    const withoutKey: SyncEnv = { ...env, RATE_KEY: undefined };
    const response = await send('/health', { counts, withEnv: withoutKey });
    expect([response.status, await response.json(), counts.keys]).toEqual([
      500,
      { error: 'not_configured', missing: 'RATE_KEY' },
      [],
    ]);
  });

  it('serves /health uncounted and logs when the counts cannot be read, so it reports D1 itself', async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const broken: Counts = { add: () => Promise.reject(new Error('D1 down')) };
    const response = await send('/health', { counts: broken });
    expect([response.status, error.mock.calls[0]?.[0]]).toEqual([
      200,
      'limit: the request count failed',
    ]);
    error.mockRestore();
  });

  it('refuses /v1/devices with 503, registering nothing, when the counts cannot be read', async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const batches: unknown[] = [];
    const watched: SyncEnv = {
      ...env,
      DB: {
        prepare: () => statement,
        batch: (statements) => {
          batches.push(statements);
          return Promise.resolve([]);
        },
      },
    };
    const broken: Counts = { add: () => Promise.reject(new Error('D1 down')) };
    const response = await send('/v1/devices', {
      method: 'POST',
      body: '{}',
      counts: broken,
      withEnv: watched,
    });
    expect([
      response.status,
      await response.json(),
      batches.length,
      error.mock.calls[0]?.[0],
    ]).toEqual([
      503,
      { error: 'unavailable' },
      0,
      'limit: the request count failed',
    ]);
    error.mockRestore();
  });
});
