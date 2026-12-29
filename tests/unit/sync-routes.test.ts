import { createLocalJWKSet, SignJWT } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DOOR_CLIENT_HEADER,
  DOOR_SECRET_HEADER,
} from '../../apps/door/worker/door';
import type { Equal } from '../../apps/door/worker/origin';
import { hashToken } from '../../apps/sync-worker/src/devices';
import {
  networkKey,
  windowOf,
  type Counts,
} from '../../apps/sync-worker/src/limit';
import {
  CODE_CLAIM_LIMIT,
  CODE_FAILURE_LIMIT,
  codeHash,
} from '../../apps/sync-worker/src/pairing-codes';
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
const ROUTE_KEYS = [
  'GET /health',
  'POST /v1/content-reports',
  'GET /v1/content-reports/health',
  'POST /v1/devices',
  'POST /v1/pairings',
  'POST /v1/pairings/claim',
  'POST /v1/pairings/code',
  'POST /v1/pairings/code/claim',
  'GET /v1/saves',
  'PUT /v1/saves',
  'GET /v1/saves/versions',
  'GET /v1/staff/content-reports',
  'POST /v1/staff/content-reports/:id/resolve',
] as const;

/** A route as the table lists it: its method, a space, its path. */
type RouteKey = (typeof ROUTE_KEYS)[number];

const methodOf = (key: RouteKey) => key.slice(0, key.indexOf(' '));
const pathOf = (key: RouteKey) => key.slice(key.indexOf(' ') + 1);

const STAFF_KEYS = ROUTE_KEYS.filter((key) =>
  pathOf(key).startsWith('/v1/staff/'),
);
/** The routes that take a device token: the saves (#166) and making a pairing (#169, #170). */
const DEVICE_KEYS = ROUTE_KEYS.filter(
  (key) =>
    pathOf(key).startsWith('/v1/saves') ||
    key === 'POST /v1/pairings' ||
    key === 'POST /v1/pairings/code',
);

/** A D1 statement that answers every query, so a route can run in Node. */
const statement: ReturnType<SyncEnv['DB']['prepare']> = {
  bind: () => statement,
  run: () => Promise.resolve({}),
  all: () => Promise.resolve({ results: [] }),
  first: () => Promise.resolve(null),
};

/** A device lookup that finds one: every token belongs to `player-a`. */
const deviceFound: ReturnType<SyncEnv['DB']['prepare']> = {
  ...statement,
  bind: () => deviceFound,
  first: () => Promise.resolve({ player_id: 'player-a' }),
};

const DOOR_SECRET = 'the-dev-door-secret';

const env: SyncEnv = {
  COMMIT: 'test',
  SIGNUPS: 'open',
  RATE_KEY: 'the-rate-key',
  DOOR_SECRET,
  ACCESS_TEAM: 'https://staff-test.cloudflareaccess.com',
  ACCESS_AUD: 'the-staff-app',
  // A token is looked up in devices; every other query gets the plain answer.
  DB: {
    prepare: (query) =>
      /\bFROM devices\b/.test(query) ? deviceFound : statement,
    // D1 answers a batch with one result per statement; each changes one row here.
    batch: (statements) =>
      Promise.resolve(statements.map(() => ({ meta: { changes: 1 } }))),
  },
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
    RouteKey,
    {
      /** The query string the route needs, without its `?`. */
      query?: string;
      request: {
        method: string;
        body?: string;
        headers?: Record<string, string>;
      };
      status: number;
    }
  >
> = {
  'GET /health': { request: { method: 'GET' }, status: 200 },
  'POST /v1/content-reports': {
    request: { method: 'POST', body: REPORT },
    status: 201,
  },
  'GET /v1/content-reports/health': {
    request: { method: 'GET' },
    status: 200,
  },
  'POST /v1/devices': { request: { method: 'POST', body: '{}' }, status: 201 },
  'POST /v1/pairings': {
    request: {
      method: 'POST',
      body: '{}',
      headers: { authorization: 'Bearer any' },
    },
    status: 201,
  },
  // The stand-in D1 holds no pairing: a well-formed claim gets the one 401.
  'POST /v1/pairings/claim': {
    request: {
      method: 'POST',
      body: JSON.stringify({ pairingToken: 'a'.repeat(43) }),
    },
    status: 401,
  },
  // The stand-in D1 stores the code pairing (#170).
  'POST /v1/pairings/code': {
    request: {
      method: 'POST',
      body: JSON.stringify({ saveKey: 'k'.repeat(43) }),
      headers: { authorization: 'Bearer any' },
    },
    status: 201,
  },
  // The stand-in D1 holds no code pairing: a well-formed claim gets the one 401.
  'POST /v1/pairings/code/claim': {
    request: { method: 'POST', body: JSON.stringify({ code: '123456' }) },
    status: 401,
  },
  // The stand-in D1 holds no save: none to fetch, a first one stored.
  'GET /v1/saves': {
    query: 'course=id-en',
    request: { method: 'GET', headers: { authorization: 'Bearer any' } },
    status: 404,
  },
  'PUT /v1/saves': {
    query: 'course=id-en',
    request: {
      method: 'PUT',
      body: 'ciphertext',
      headers: { authorization: 'Bearer any', 'if-none-match': '*' },
    },
    status: 201,
  },
  'GET /v1/saves/versions': {
    query: 'course=id-en',
    request: { method: 'GET', headers: { authorization: 'Bearer any' } },
    status: 200,
  },
  'GET /v1/staff/content-reports': { request: { method: 'GET' }, status: 200 },
  // The stand-in D1 holds no report, so there is none to resolve.
  'POST /v1/staff/content-reports/:id/resolve': {
    request: {
      method: 'POST',
      body: JSON.stringify({ outcome: 'accepted', reason: 'Corrected.' }),
    },
    status: 404,
  },
};

/** The request `key` accepts, from one network, with the staff token. */
const accepted = (key: RouteKey) => {
  const { request } = ACCEPTED[key];
  return {
    ...request,
    headers: {
      'cf-connecting-ip': '203.0.113.7',
      [ACCESS_HEADER]: staffToken,
      ...request.headers,
    },
  };
};

/** Where `key`'s accepted request goes: its path and the query it needs. */
const addressOf = (key: RouteKey) => {
  const { query } = ACCEPTED[key];
  return query === undefined ? pathOf(key) : `${pathOf(key)}?${query}`;
};

describe('the sync route table (#164 AC3)', () => {
  it('lists exactly the routes the Worker serves', () => {
    expect(Object.keys(ROUTES).sort()).toEqual([...ROUTE_KEYS].sort());
  });

  it.each(ROUTE_KEYS)(
    '%s has a request limit of whole, positive numbers',
    (key) => {
      const { limit } = ROUTES[key];
      expect([
        Number.isInteger(limit.requests) && limit.requests > 0,
        Number.isInteger(limit.perSeconds) && limit.perSeconds > 0,
      ]).toEqual([true, true]);
    },
  );

  it.each(ROUTE_KEYS)(
    '%s says whether it serves or refuses a request it could not count',
    (key) => {
      expect(['serve', 'refuse']).toContain(ROUTES[key].whenUncounted);
    },
  );

  it('serves only /health uncounted: every route that changes state refuses', () => {
    expect(
      ROUTE_KEYS.filter((key) => ROUTES[key].whenUncounted === 'serve'),
    ).toEqual(['GET /health']);
  });

  it.each(ROUTE_KEYS)(
    '%s refuses an unknown query parameter with 422',
    async (key) => {
      const method = methodOf(key);
      const address = addressOf(key);
      const response = await fetchRoute(
        `${address}${address.includes('?') ? '&' : '?'}debug=1`,
        method,
        method === 'POST' ? '{}' : undefined,
      );
      expect([response.status, await response.json()]).toEqual([
        422,
        { error: 'invalid_field', field: 'debug' },
      ]);
    },
  );

  it.each(ROUTE_KEYS)(
    '%s answers a method its path is not listed with by 405, naming every one it is',
    async (key) => {
      const path = pathOf(key);
      const listed = ROUTE_KEYS.filter((other) => pathOf(other) === path)
        .map(methodOf)
        .sort();
      const unlisted = ['DELETE', 'GET', 'POST', 'PUT'].find(
        (method) => !listed.includes(method),
      );
      const response = await fetchRoute(path, unlisted);
      expect([response.status, response.headers.get('allow')]).toEqual([
        405,
        listed.join(', '),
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

  it('serves /v1/pairings/claim through the table, with no device token', async () => {
    const response = await fetchRoute(
      '/v1/pairings/claim',
      'POST',
      JSON.stringify({ pairingToken: 'a'.repeat(43) }),
    );
    expect([response.status, await response.json()]).toEqual([
      401,
      { error: 'unauthorised' },
    ]);
  });

  it('serves /v1/pairings/code/claim through the table, with no device token', async () => {
    const response = await fetchRoute(
      '/v1/pairings/code/claim',
      'POST',
      JSON.stringify({ code: '123456' }),
    );
    expect([response.status, await response.json()]).toEqual([
      401,
      { error: 'unauthorised' },
    ]);
  });

  it('limits code claims to CODE_CLAIM_LIMIT per network (#170 AC2)', () => {
    expect(ROUTES['POST /v1/pairings/code/claim'].limit).toEqual(
      CODE_CLAIM_LIMIT,
    );
  });

  it('limits code uploads as QR pairings are limited, per network and per device', () => {
    const code = ROUTES['POST /v1/pairings/code'];
    const qr = ROUTES['POST /v1/pairings'];
    expect([code.limit, code.deviceLimit]).toEqual([qr.limit, qr.deviceLimit]);
  });

  it('serves /v1/devices through the table', async () => {
    expect((await fetchRoute('/v1/devices', 'POST', '{}')).status).toBe(201);
  });
});

describe('the routes that take a device token (#166, #169)', () => {
  it.each(DEVICE_KEYS)(
    '%s answers 401 when its token is no device’s, reading nothing but the device lookup',
    async (key) => {
      const prepare = vi.fn((_query: string) => statement);
      const response = await send(addressOf(key), {
        ...accepted(key),
        withEnv: { ...env, DB: { ...env.DB, prepare } },
      });
      expect([
        response.status,
        await response.json(),
        prepare.mock.calls.map(([query]) => /\bFROM devices\b/.test(query)),
      ]).toEqual([401, { error: 'unauthorised' }, [true]]);
    },
  );
});

describe('the device limits (#164 AC2)', () => {
  /** `key`'s accepted request from the device holding `token`. */
  const fromDevice = (key: RouteKey, token: string, counts: Counts) => {
    const sample = accepted(key);
    return {
      ...sample,
      headers: { ...sample.headers, authorization: `Bearer ${token}` },
      counts,
    };
  };

  it.each(ROUTE_KEYS)(
    '%s has a device limit exactly when it takes a device token',
    (key) => {
      expect(ROUTES[key].deviceLimit !== undefined).toBe(
        DEVICE_KEYS.includes(key),
      );
    },
  );

  it.each(DEVICE_KEYS)(
    '%s accepts one device’s last request under its limit and answers the next with 429 and the wait',
    async (key) => {
      const counts = memoryCounts();
      const { requests, perSeconds } = ROUTES[key].deviceLimit ?? {
        requests: 0,
        perSeconds: 0,
      };
      const statuses = [];
      // one scenario: one device sends one more request than its limit
      for (let sent = 0; sent < requests; sent += 1)
        statuses.push(
          (await send(addressOf(key), fromDevice(key, 'device-a', counts)))
            .status,
        );
      const refused = await send(
        addressOf(key),
        fromDevice(key, 'device-a', counts),
      );
      expect([
        statuses.at(-1),
        refused.status,
        refused.headers.get('retry-after'),
        await refused.json(),
      ]).toEqual([
        ACCEPTED[key].status,
        429,
        String(perSeconds - 30),
        { error: 'too_many_requests' },
      ]);
    },
  );

  it.each(DEVICE_KEYS)(
    '%s still serves another device on the same network once one is refused',
    async (key) => {
      const counts = memoryCounts();
      const { requests } = ROUTES[key].deviceLimit ?? { requests: 0 };
      // one scenario: device-a uses up its limit, then device-b asks once
      for (let sent = 0; sent <= requests; sent += 1)
        await send(addressOf(key), fromDevice(key, 'device-a', counts));
      expect(
        (await send(addressOf(key), fromDevice(key, 'device-b', counts)))
          .status,
      ).toBe(ACCEPTED[key].status);
    },
  );

  it('counts a device under a keyed hash, never its token', async () => {
    const counts = memoryCounts();
    const token = 'the-device-token-in-clear';
    await send(
      '/v1/saves?course=id-en',
      fromDevice('GET /v1/saves', token, counts),
    );
    const lookup = Array.from(await hashToken(token), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    expect([
      counts.keys.length,
      counts.keys.every((key) => /^[\da-f]{64}$/.test(key)),
      counts.keys.some((key) => key.includes(token) || key === lookup),
      new Set(counts.keys).size,
    ]).toEqual([2, true, false, 2]);
  });

  it.each(DEVICE_KEYS)(
    '%s answers 503 when the device’s count cannot be made, serving nothing',
    async (key) => {
      const counted = memoryCounts();
      // The network's count is made; the device's, the second, fails.
      const counts: Counts = {
        add: (...args) =>
          counted.keys.length === 0
            ? counted.add(...args)
            : Promise.reject(new Error('D1 is down')),
        release: (...args) => counted.release(...args),
      };
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const response = await send(addressOf(key), {
        ...fromDevice(key, 'device-a', memoryCounts()),
        counts,
      });
      expect([
        response.status,
        await response.json(),
        error.mock.calls.map(([message]: unknown[]) => message),
      ]).toEqual([
        503,
        { error: 'unavailable' },
        ['limit: the device count failed'],
      ]);
      error.mockRestore();
    },
  );

  it('counts a token that is no device’s by its network alone', async () => {
    const counts = memoryCounts();
    const prepare = vi.fn((_query: string) => statement);
    const response = await send('/v1/saves?course=id-en', {
      ...fromDevice('GET /v1/saves', 'made-up', counts),
      withEnv: { ...env, DB: { ...env.DB, prepare } },
    });
    expect([response.status, counts.keys.length]).toEqual([401, 1]);
  });
});

describe('the staff routes (#52 AC5)', () => {
  it('are the only ones marked for staff', () => {
    expect(ROUTE_KEYS.filter((key) => ROUTES[key].staff === true)).toEqual(
      STAFF_KEYS,
    );
  });

  it.each(STAFF_KEYS)(
    '%s answers 401 without an Access token, reading nothing from D1',
    async (key) => {
      const prepare = vi.fn(() => statement);
      const response = await send(pathOf(key), {
        ...accepted(key),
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
    const { requests } =
      ROUTES['POST /v1/staff/content-reports/:id/resolve'].limit;
    const resolve = (id: string) =>
      send(`/v1/staff/content-reports/${id}/resolve`, {
        ...accepted('POST /v1/staff/content-reports/:id/resolve'),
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

// A code claim over its limit answers as an unknown code does (#170 AC2),
// tested below; every other route answers 429 and the wait.
const ANSWERS_429 = ROUTE_KEYS.filter(
  (key) => key !== 'POST /v1/pairings/code/claim',
);

describe('the request limits (#164 AC2)', () => {
  it('answers a code claim over its limit as an unknown code, reading no pairing (#170 AC2)', async () => {
    const counts = memoryCounts();
    const prepared: string[] = [];
    const withEnv: SyncEnv = {
      ...env,
      DB: {
        ...env.DB,
        prepare: (query) => {
          prepared.push(query);
          return env.DB.prepare(query);
        },
      },
    };
    const claim = () =>
      send('/v1/pairings/code/claim', {
        method: 'POST',
        body: JSON.stringify({ code: '123456' }),
        counts,
        withEnv,
      });
    // one scenario: one network spends its limit on wrong codes, then once more
    const unknown = await claim();
    for (let sent = 1; sent < CODE_CLAIM_LIMIT.requests; sent += 1)
      await claim();
    prepared.length = 0;
    const refused = await claim();
    expect([
      refused.status,
      await refused.json(),
      [...refused.headers.keys()].sort(),
      prepared,
    ]).toEqual([
      unknown.status,
      await unknown.json(),
      [...unknown.headers.keys()].sort(),
      [],
    ]);
  });

  it('lets one of ten wrong code claims sent at once reach a pairing when one failure is left (#170)', async () => {
    const counted = memoryCounts();
    // Every count waits a turn of the event loop, as D1 does, so the ten
    // claims run side by side.
    const later = <T>(value: Promise<T>): Promise<T> =>
      new Promise((resolve) => setTimeout(resolve, 0)).then(() => value);
    const counts: Counts = Object.fromEntries(
      Object.entries(counted).map(([name, method]) => [
        name,
        typeof method === 'function'
          ? (...args: unknown[]) =>
              later((method as (...a: unknown[]) => Promise<unknown>)(...args))
          : method,
      ]),
    ) as unknown as Counts;
    const everyNetwork = await networkKey('every-network', 'the-rate-key');
    const windowEnd = windowOf(NOW, CODE_FAILURE_LIMIT.perSeconds).end;
    for (let n = 1; n < CODE_FAILURE_LIMIT.requests; n += 1)
      await counted.add(
        'POST /v1/pairings/code/claim failed',
        everyNetwork,
        windowEnd,
        NOW / 1000,
      );
    let lookups = 0;
    const withEnv: SyncEnv = {
      ...env,
      DB: {
        ...env.DB,
        prepare: (query) => {
          if (/\bpairings\b/.test(query)) lookups += 1;
          return env.DB.prepare(query);
        },
      },
    };
    // What one wrong claim alone looks up, with counts of its own.
    await send('/v1/pairings/code/claim', {
      method: 'POST',
      body: JSON.stringify({ code: '999990' }),
      headers: { 'cf-connecting-ip': '192.0.2.7' },
      counts: memoryCounts(),
      withEnv,
    });
    const lookupsOfOneClaim = lookups;
    lookups = 0;
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, n) =>
        send('/v1/pairings/code/claim', {
          method: 'POST',
          body: JSON.stringify({ code: `99999${String(n)}` }),
          headers: { 'cf-connecting-ip': `198.51.${String(n)}.7` },
          counts,
          withEnv,
        }),
      ),
    );
    expect({
      oneClaimLooksUp: lookupsOfOneClaim > 0,
      statuses: answers.map((answer) => answer.status),
      lookups,
    }).toEqual({
      oneClaimLooksUp: true,
      statuses: new Array<number>(10).fill(401),
      lookups: lookupsOfOneClaim,
    });
  });

  it('logs once per window when the failure cap refuses a code claim, naming the route and the window and no address or code (#1429)', async () => {
    const counts = memoryCounts();
    const everyNetwork = await networkKey('every-network', 'the-rate-key');
    const windowEnd = windowOf(NOW, CODE_FAILURE_LIMIT.perSeconds).end;
    for (let n = 0; n < CODE_FAILURE_LIMIT.requests; n += 1)
      await counts.add(
        'POST /v1/pairings/code/claim failed',
        everyNetwork,
        windowEnd,
        NOW / 1000,
      );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const capLogged = new Set<number>();
    const statuses: number[] = [];
    for (let n = 0; n < 3; n += 1)
      statuses.push(
        (
          await route(
            new Request('https://sync.test/v1/pairings/code/claim', {
              method: 'POST',
              headers: { 'cf-connecting-ip': `198.51.100.${String(n)}` },
              body: JSON.stringify({ code: `12345${String(n)}` }),
            }),
            env,
            { counts, now: () => NOW, equal: sameBytes, staffKeys, capLogged },
          )
        ).status,
      );
    const lines = warn.mock.calls.map((call) => call.map(String).join(' '));
    warn.mockRestore();
    expect({
      statuses,
      lines: lines.length,
      namesRoute: lines[0]?.includes('POST /v1/pairings/code/claim'),
      namesWindow: lines[0]?.includes(new Date(windowEnd * 1000).toISOString()),
      namesNoAddressOrCode: !/198\.51|12345/.test(lines.join(' ')),
    }).toEqual({
      statuses: [401, 401, 401],
      lines: 1,
      namesRoute: true,
      namesWindow: true,
      namesNoAddressOrCode: true,
    });
  });

  it.each(ANSWERS_429)(
    '%s accepts its limit’s last request and answers the next with 429 and the wait',
    async (key) => {
      const counts = memoryCounts();
      const { requests } = ROUTES[key].limit;
      // Each request names a device of its own, so only the network's count
      // can refuse it, never a device's (#164 AC2).
      const request = (sent: number) => {
        const sample = accepted(key);
        return {
          ...sample,
          headers: {
            ...sample.headers,
            ...(DEVICE_KEYS.includes(key)
              ? { authorization: `Bearer device-${String(sent)}` }
              : {}),
          },
          counts,
        };
      };
      const statuses = [];
      // one scenario: one network sends one more request than its limit
      for (let sent = 0; sent <= requests; sent += 1)
        statuses.push((await send(addressOf(key), request(sent))).status);
      const refused = await send(addressOf(key), request(requests + 1));
      expect([
        statuses.at(-2),
        statuses.at(-1),
        refused.headers.get('retry-after'),
        refused.headers.get('cache-control'),
        await refused.json(),
      ]).toEqual([
        ACCEPTED[key].status,
        429,
        String(ROUTES[key].limit.perSeconds - 30),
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
    const broken: Counts = {
      add: () => Promise.reject(new Error('D1 down')),
      release: () => Promise.reject(new Error('D1 down')),
    };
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
    const broken: Counts = {
      add: () => Promise.reject(new Error('D1 down')),
      release: () => Promise.reject(new Error('D1 down')),
    };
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

/** The env with a D1 whose batches reject with `failures` in turn, then succeed. */
function batchesFailing(...failures: unknown[]) {
  let batches = 0;
  const withEnv: SyncEnv = {
    ...env,
    DB: {
      ...env.DB,
      batch: (statements: unknown[]) => {
        batches += 1;
        if (batches <= failures.length)
          return Promise.reject(failures[batches - 1] as Error);
        return Promise.resolve(
          statements.map(() => ({ meta: { changes: 1 } })),
        );
      },
    },
  };
  return { withEnv, batches: () => batches };
}

const uploadCode = (withEnv: SyncEnv) =>
  send('/v1/pairings/code', {
    method: 'POST',
    body: JSON.stringify({ saveKey: 'k'.repeat(43) }),
    headers: { 'cf-connecting-ip': '203.0.113.7', authorization: 'Bearer any' },
    withEnv,
  });

describe('a code pairing on D1 (#170 AC1)', () => {
  it('draws a new code when D1 says a live code has its hash, answering 201 from the second batch', async () => {
    const d1 = batchesFailing(
      new Error(
        'D1_ERROR: UNIQUE constraint failed: pairings.secret_hash: SQLITE_CONSTRAINT',
      ),
    );
    const response = await uploadCode(d1.withEnv);
    expect([response.status, d1.batches()]).toEqual([201, 2]);
  });

  it('passes any other D1 error on, drawing no new code', async () => {
    const d1 = batchesFailing(new Error('D1_ERROR: database is locked'));
    await expect(uploadCode(d1.withEnv)).rejects.toThrow('database is locked');
    expect(d1.batches()).toBe(1);
  });

  it('passes on a thrown value that is not an Error, drawing no new code', async () => {
    const d1 = batchesFailing('not an error');
    await expect(uploadCode(d1.withEnv)).rejects.toBe('not an error');
    expect(d1.batches()).toBe(1);
  });
});

/** A guess's code: the sweep `000000`, `000001`, … an attacker would send. */
const guessed = (index: number) => String(index).padStart(6, '0');

/** Hex of a hash, so a fake D1 can key its rows by it. */
const hexOf = (bytes: ArrayBuffer | Uint8Array) =>
  Buffer.from(
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
  ).toString('hex');

describe('a brute-force sweep of code claims (#170 AC5)', () => {
  // 1,250 networks (IPv6 /48s) each send 8 guesses, 10,000 in all, sweeping
  // 000000 to 009999 in one window. The live codes sit only where a limit
  // must stop the sweep: the 6th guess of each of the first 100 networks
  // (past its network's 5) and guesses from 1,600 on (past the 1,000
  // failures every network shares). Without either limit some are found.
  const NETWORKS = 1250;
  const PER_NETWORK = 8;
  const behindNetworkLimit = Array.from(
    { length: 100 },
    (_, n) => n * PER_NETWORK + CODE_CLAIM_LIMIT.requests,
  );
  const behindFailureCap = Array.from({ length: 100 }, (_, m) => 1600 + m * 84);
  const LIVE = [...behindNetworkLimit, ...behindFailureCap].map(guessed);

  it('lets 10,000 guesses from 1,250 networks reach D1 at most 1,000 times, finds no live code, and answers every one alike', async () => {
    const live = new Map<string, string>();
    for (const code of LIVE)
      live.set(hexOf(await codeHash(code, 'the-rate-key')), code);
    const lookups = new Map<string, number>();
    const found: string[] = [];
    let network = '';
    const withEnv: SyncEnv = {
      ...env,
      DB: {
        ...env.DB,
        prepare: (query) => {
          if (!query.startsWith('DELETE FROM pairings WHERE secret_hash'))
            return env.DB.prepare(query);
          const consume: ReturnType<SyncEnv['DB']['prepare']> = {
            ...statement,
            bind: (hash) => {
              lookups.set(network, (lookups.get(network) ?? 0) + 1);
              const code = live.get(hexOf(hash as Uint8Array));
              return code === undefined
                ? statement
                : {
                    ...statement,
                    first: () => {
                      found.push(code);
                      live.delete(hexOf(hash as Uint8Array));
                      return Promise.resolve({
                        player_id: 'player-a',
                        save_key: new Uint8Array(32).buffer,
                        expires_at: Date.now() + 600_000,
                      });
                    },
                  };
            },
          };
          return consume;
        },
      },
    };
    const counts = memoryCounts();
    const answers = new Set<string>();
    for (let n = 0; n < NETWORKS; n += 1) {
      network = `2001:db8:${n.toString(16)}::1`;
      for (let g = 0; g < PER_NETWORK; g += 1) {
        const response = await send('/v1/pairings/code/claim', {
          method: 'POST',
          body: JSON.stringify({ code: guessed(n * PER_NETWORK + g) }),
          headers: { 'cf-connecting-ip': network },
          counts,
          withEnv,
        });
        answers.add(
          `${String(response.status)} ${await response.text()} ${[...response.headers.keys()].sort().join(',')}`,
        );
      }
    }
    expect({
      reachedD1: [...lookups.values()].reduce((a, b) => a + b, 0),
      mostFromOneNetwork: Math.max(...lookups.values()),
      found,
      liveLeft: live.size,
      answers: [...answers],
    }).toEqual({
      reachedD1: CODE_FAILURE_LIMIT.requests,
      mostFromOneNetwork: CODE_CLAIM_LIMIT.requests,
      found: [],
      liveLeft: LIVE.length,
      answers: ['401 {"error":"unauthorised"} content-type'],
    });
  });
});
