/**
 * Every route the sync Worker serves, in one table (#164 AC3; spec §12.9):
 * its method, the query it takes (strictly, so an unknown parameter is
 * refused with 422 naming it), and its request limit. The router serves
 * nothing the table does not list. A staff route (#52 AC5) also needs the
 * token Cloudflare Access gives staff (staff.ts), checked before its input.
 * A route that takes a body reads it through `readBody` with its own size
 * limit (validate.ts).
 *
 * The limits are enforced before a route's input is checked (#164 AC2), and
 * their counts are kept in D1 (#164 AC5, Shyden 2026-11-18; d1-counts.ts).
 */
import type { JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { submitReport, type StoreReport } from './content-reports';
import {
  authenticate,
  registerDevice,
  type FindPlayer,
  type SaveDevice,
} from './devices';
import {
  clientAddressOf,
  workerEqual,
  type Equal,
} from '../../door/worker/origin';
import { d1Counts } from './d1-counts';
import {
  checkLimit,
  deviceKey,
  networkKey,
  networkOf,
  windowOf,
  type Counts,
  type Limit,
} from './limit';
import { isStaff } from './staff';
import {
  groupByItem,
  resolution,
  RESOLUTION_MAX_BYTES,
  type ReportRow,
} from './staff-reports';
import { d1Saves } from './d1-saves';
import {
  claimPairing,
  createPairing,
  type ConsumePairing,
  type SaveClaimedDevice,
  type SavePairing,
} from './pairings';
import {
  CODE_CLAIM_LIMIT,
  CODE_FAILURE_LIMIT,
  claimCodePairing,
  unknownCode,
  createCodePairing,
  type ClaimedCodePairing,
  type ConsumeCodePairing,
  type SaveCodePairing,
} from './pairing-codes';
import {
  getSave,
  listVersions,
  putSave,
  saveQuery,
  type Course,
  type SaveStore,
} from './saves';
import { readBody, readQuery } from './validate';

/** A prepared D1 statement, as far as the routes use one. */
interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
  all(): Promise<{ readonly results: unknown[] }>;
  first(): Promise<unknown>;
}

/**
 * What the routes read from the Worker's env: the generated `Env` fits it, and
 * a unit test can stand it in without the generated types (#164).
 */
export interface SyncEnv {
  readonly COMMIT: string;
  /** The sign-up switch (#1079); a variable, so absent means closed. */
  readonly SIGNUPS?: string;
  /** The key request counts are hashed under (#164 AC2); a deploy secret. */
  readonly RATE_KEY?: string;
  /** This environment's door secret, so the door's address is believed. */
  readonly DOOR_SECRET?: string;
  /** The Access team's address, `https://<team>.cloudflareaccess.com`. */
  readonly ACCESS_TEAM?: string;
  /** The audience tag of the Access application on the staff routes. */
  readonly ACCESS_AUD?: string;
  readonly DB: {
    prepare(query: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
  };
}

export interface Route {
  readonly query: z.ZodType;
  readonly limit: Limit;
  /**
   * What a request gets when its count cannot be made (D1 failing): `serve`
   * only for a route that changes nothing and reports D1 itself (/health),
   * `refuse` (503) for every other, so no route that writes runs unlimited.
   */
  readonly whenUncounted: 'serve' | 'refuse';
  /**
   * Only for a route that takes a device token: a second limit, counted on
   * the verified device after its token is checked (#164 AC2).
   */
  readonly deviceLimit?: Limit;
  /** Only for staff: refused with 401 without a valid Access token. */
  readonly staff?: true;
  /**
   * Only for a route whose limit must tell a guesser nothing: the answer a
   * request over the route's limit gets in place of 429 and the wait
   * (#170 AC2).
   */
  readonly whenLimited?: () => Response;
  /**
   * Only for a route open to guessing: how an IPv6 network is counted, by
   * /48 in place of /64, so a sender with many /64s counts once (#170).
   */
  readonly v6Bits?: 48;
  /**
   * Only for a route open to guessing: a limit on its failed answers (401)
   * across every network; past it the route answers `whenLimited` until the
   * window ends (#170). Each request reserves one failure before it is
   * served, in the same atomic count as any limit, and gives it back unless
   * it fails, so requests at the same moment cannot pass the limit together.
   */
  readonly failureLimit?: Limit;
  /**
   * `id` is what the path has at `:id`, or empty for a path without one;
   * `playerId` is the verified device's player on a route with a device
   * limit, or empty on every other.
   */
  readonly handle: (
    request: Request,
    env: SyncEnv,
    id: string,
    playerId: string,
  ) => Promise<Response>;
}

const json = (
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
) =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', ...headers },
  });

/**
 * `GET /health`: what the dev deploy's verify job reads to prove the live
 * Worker is the commit just deployed and its D1 binding answers a query.
 */
async function health(_request: Request, env: SyncEnv): Promise<Response> {
  try {
    await env.DB.prepare('SELECT 1').run();
  } catch (error) {
    // The response says only `unreachable`; the cause goes to the Worker logs.
    console.error('health: D1 query failed', error);
    return json({ ok: false, commit: env.COMMIT, db: 'unreachable' }, 503);
  }
  return json({ ok: true, commit: env.COMMIT, db: 'ok' }, 200);
}

/** Saves a registration: the player and its device, in one D1 batch. */
const saveDevice =
  (env: SyncEnv): SaveDevice =>
  async (device) => {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO players (id, created_at) VALUES (?, ?)').bind(
        device.playerId,
        device.createdAt,
      ),
      env.DB.prepare(
        'INSERT INTO devices (id, player_id, token_hash, created_at) VALUES (?, ?, ?, ?)',
      ).bind(
        device.deviceId,
        device.playerId,
        device.tokenHash,
        device.createdAt,
      ),
    ]);
  };

/** `POST /v1/devices` (#163): a new anonymous player and its first device. */
const devices = (request: Request, env: SyncEnv): Promise<Response> =>
  registerDevice(request, saveDevice(env), {
    uuid: () => crypto.randomUUID(),
    now: () => Date.now(),
    signups: env.SIGNUPS,
  });

/**
 * Stores a QR pairing and deletes every pairing whose time is up, in one D1
 * batch (#169), so no used-up pairing stays in D1.
 */
const savePairing =
  (env: SyncEnv): SavePairing =>
  async (pairing, now) => {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pairings WHERE expires_at <= ?').bind(now),
      env.DB.prepare(
        "INSERT INTO pairings (id, player_id, kind, secret_hash, expires_at, created_at) VALUES (?, ?, 'qr', ?, ?, ?)",
      ).bind(
        pairing.id,
        pairing.playerId,
        pairing.secretHash,
        pairing.expiresAt,
        pairing.createdAt,
      ),
    ]);
  };

const pairings = (
  request: Request,
  env: SyncEnv,
  _id: string,
  playerId: string,
): Promise<Response> =>
  createPairing(request, playerId, savePairing(env), {
    uuid: () => crypto.randomUUID(),
    now: () => Date.now(),
  });

/**
 * Deletes the QR pairing a claim names in the one statement that reads it
 * (#169), so a claimed or expired pairing never stays in D1; pairings whose
 * time ran out unclaimed go with the next pairing made.
 */
const consumePairing =
  (env: SyncEnv): ConsumePairing =>
  async (secretHash) => {
    const row = (await env.DB.prepare(
      "DELETE FROM pairings WHERE secret_hash = ? AND kind = 'qr' RETURNING player_id, expires_at",
    )
      .bind(secretHash)
      .first()) as { player_id: string; expires_at: number } | null;
    return row === null
      ? null
      : { playerId: row.player_id, expiresAt: row.expires_at };
  };

/** Adds a claimed pairing's new device (#169). */
const saveClaimedDevice =
  (env: SyncEnv): SaveClaimedDevice =>
  async (device) => {
    await env.DB.prepare(
      'INSERT INTO devices (id, player_id, token_hash, created_at) VALUES (?, ?, ?, ?)',
    )
      .bind(
        device.deviceId,
        device.playerId,
        device.tokenHash,
        device.createdAt,
      )
      .run();
  };

/** `POST /v1/pairings/claim` (#169): a new device for the pairing's player. */
const claim = (request: Request, env: SyncEnv): Promise<Response> =>
  claimPairing(request, consumePairing(env), saveClaimedDevice(env), {
    uuid: () => crypto.randomUUID(),
    now: () => Date.now(),
  });

/** What SQLite says when a live code pairing already holds the hash (#170). */
const SECRET_HASH_TAKEN = 'UNIQUE constraint failed: pairings.secret_hash';

/** The deps every code route gets: real ids, the clock, and RATE_KEY. */
const codeDeps = (env: SyncEnv) => ({
  uuid: () => crypto.randomUUID(),
  now: () => Date.now(),
  // The router has answered 500 already when RATE_KEY is unset.
  secret: env.RATE_KEY ?? '',
});

/**
 * One D1 batch (#170 AC4): every pairing whose time is up goes, then the code
 * pairing is added. A hash a live code already holds breaks the unique index,
 * which is a clash; every other failure is passed on.
 */
const saveCodePairing =
  (env: SyncEnv): SaveCodePairing =>
  async (pairing, now) => {
    const sweep = env.DB.prepare(
      'DELETE FROM pairings WHERE expires_at <= ?',
    ).bind(now);
    const insert = env.DB.prepare(
      "INSERT INTO pairings (id, player_id, kind, secret_hash, save_key, expires_at, created_at) VALUES (?, ?, 'code', ?, ?, ?, ?)",
    ).bind(
      pairing.id,
      pairing.playerId,
      pairing.secretHash,
      pairing.saveKey,
      pairing.expiresAt,
      pairing.createdAt,
    );
    try {
      await env.DB.batch([sweep, insert]);
    } catch (failure) {
      const clash =
        failure instanceof Error && failure.message.includes(SECRET_HASH_TAKEN);
      if (!clash) throw failure;
      return 'clash';
    }
    return 'saved';
  };

/** `POST /v1/pairings/code` (#170): a 6-digit code holding the save key. */
const codePairing = (
  request: Request,
  env: SyncEnv,
  _id: string,
  playerId: string,
): Promise<Response> =>
  createCodePairing(request, playerId, saveCodePairing(env), codeDeps(env));

/**
 * The code pairing a claim names, deleted by the one statement that reads it
 * (#170 AC3), so a claimed code never stays in D1.
 */
const consumeCodePairing =
  (env: SyncEnv): ConsumeCodePairing =>
  async (secretHash): Promise<ClaimedCodePairing | null> => {
    const row = (await env.DB.prepare(
      "DELETE FROM pairings WHERE secret_hash = ? AND kind = 'code' RETURNING player_id, save_key, expires_at",
    )
      .bind(secretHash)
      .first()) as {
      player_id: string;
      save_key: ArrayBuffer;
      expires_at: number;
    } | null;
    if (row === null) return null;
    return {
      playerId: row.player_id,
      saveKey: new Uint8Array(row.save_key),
      expiresAt: row.expires_at,
    };
  };

/** `POST /v1/pairings/code/claim` (#170): a new device, and the save key. */
const codeClaim = (request: Request, env: SyncEnv): Promise<Response> =>
  claimCodePairing(
    request,
    consumeCodePairing(env),
    saveClaimedDevice(env),
    codeDeps(env),
  );

const NO_QUERY = z.strictObject({});

/** The CHECK on content_report_quota.n (migration 0003) refusing the 11th. */
const DAILY_LIMIT_CHECK = 'CHECK constraint failed: content_report_daily_limit';
/** SQLite's message when content_reports_one_per_item refuses a row. */
const ONE_PER_ITEM = 'UNIQUE constraint failed: content_reports.install_id';

/**
 * Stores a report in one D1 batch, which D1 runs as a transaction (§B.2): the
 * day's count rises by one, the report is inserted, and the install's quota
 * rows for earlier days go (AC6). The 11th of a day breaks the count's CHECK
 * and a second open report on an item breaks the unique index; either rolls
 * the whole batch back, so a refused report uses none of the quota.
 */
const storeReport =
  (env: SyncEnv): StoreReport =>
  async (report) => {
    try {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO content_report_quota (install_id, utc_day, n) VALUES (?, ?, 1)
           ON CONFLICT (install_id, utc_day) DO UPDATE SET n = n + 1`,
        ).bind(report.installId, report.utcDay),
        env.DB.prepare(
          `INSERT INTO content_reports (id, created_at, course, kind, item_id,
             problem, suggestion, note, app_version, content_version, install_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          report.id,
          report.createdAt,
          report.course,
          report.kind,
          report.itemId,
          report.problem,
          report.suggestion,
          report.note,
          report.appVersion,
          report.contentVersion,
          report.installId,
        ),
        env.DB.prepare(
          'DELETE FROM content_report_quota WHERE install_id = ? AND utc_day < ?',
        ).bind(report.installId, report.utcDay),
      ]);
      return 'stored';
    } catch (error) {
      const message = String(error);
      if (message.includes(DAILY_LIMIT_CHECK)) return 'over_quota';
      if (message.includes(ONE_PER_ITEM)) return 'duplicate';
      throw error;
    }
  };

/** `POST /v1/content-reports` (#52). */
const contentReports = (request: Request, env: SyncEnv): Promise<Response> =>
  submitReport(request, storeReport(env), {
    uuid: () => crypto.randomUUID(),
    now: () => Date.now(),
  });

/** `GET /v1/content-reports/health` (#52 AC7): 200 when D1 answers. */
async function contentReportsHealth(
  _request: Request,
  env: SyncEnv,
): Promise<Response> {
  try {
    await env.DB.prepare('SELECT 1 FROM content_reports LIMIT 1').run();
  } catch (error) {
    console.error('content reports health: D1 query failed', error);
    return json({ ok: false }, 503);
  }
  return json({ ok: true }, 200);
}

/** The most reports one list gives; the rest follow as these are dealt with. */
const STAFF_PAGE = 200;

/** The staff list: how many reports are open, and the oldest, by item. */
async function staffReports(
  _request: Request,
  env: SyncEnv,
): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, created_at, course, kind, item_id, problem, suggestion, note,
       app_version, content_version, COUNT(*) OVER () AS open
     FROM content_reports ORDER BY created_at, id LIMIT ?`,
  )
    .bind(STAFF_PAGE)
    .all();
  const rows = results as (ReportRow & { readonly open: number })[];
  return json({ open: rows[0]?.open ?? 0, items: groupByItem(rows) }, 200);
}

/**
 * Staff have dealt with a report: its row goes. Why it went is kept in the
 * item's history in git (design §B.3), not here.
 */
async function resolveReport(
  request: Request,
  env: SyncEnv,
  id: string,
): Promise<Response> {
  const body = await readBody(request, resolution, RESOLUTION_MAX_BYTES);
  if (!body.ok) return body.response;
  const gone = await env.DB.prepare(
    'DELETE FROM content_reports WHERE id = ? RETURNING id',
  )
    .bind(id)
    .first();
  return gone === null
    ? json({ error: 'not_found' }, 404)
    : json({ id, outcome: body.data.outcome }, 200);
}

/** The player a live device token belongs to: a revoked device finds none. */
const findPlayer =
  (env: SyncEnv): FindPlayer =>
  async (tokenHash) => {
    const row = (await env.DB.prepare(
      'SELECT player_id FROM devices WHERE token_hash = ? AND revoked_at IS NULL',
    )
      .bind(tokenHash)
      .first()) as { player_id: string } | null;
    return row === null ? null : row.player_id;
  };

/**
 * A save route (#166): the router has checked the device's token, which
 * names the player, and the course; saves are read from and written to D1.
 */
const saveRoute =
  (
    serve: (
      request: Request,
      playerId: string,
      course: Course,
      store: SaveStore,
    ) => Promise<Response>,
  ) =>
  (
    request: Request,
    env: SyncEnv,
    _id: string,
    playerId: string,
  ): Promise<Response> => {
    const { course } = saveQuery.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return serve(request, playerId, course, d1Saves(env.DB));
  };

// A device pushes at most every 30 s while played (spec §6.6): 10 a minute
// on each save route leaves room for a reconnect's catch-up and no more.
const DEVICE_LIMIT: Limit = { requests: 10, perSeconds: 60 };

export const ROUTES: Readonly<
  Record<
    | 'GET /health'
    | 'POST /v1/content-reports'
    | 'GET /v1/content-reports/health'
    | 'POST /v1/devices'
    | 'POST /v1/pairings'
    | 'POST /v1/pairings/claim'
    | 'POST /v1/pairings/code'
    | 'POST /v1/pairings/code/claim'
    | 'GET /v1/saves'
    | 'PUT /v1/saves'
    | 'GET /v1/saves/versions'
    | 'GET /v1/staff/content-reports'
    | 'POST /v1/staff/content-reports/:id/resolve',
    Route
  >
> = {
  'GET /health': {
    query: NO_QUERY,
    limit: { requests: 60, perSeconds: 60 },
    whenUncounted: 'serve',
    handle: health,
  },
  'POST /v1/content-reports': {
    query: NO_QUERY,
    // A day's window per network (#1086): the per-install daily quota names
    // an install id the client chooses, so a client rotating ids is held
    // here, by a network it cannot choose, at 50 reports a day.
    limit: { requests: 50, perSeconds: 86_400 },
    whenUncounted: 'refuse',
    handle: contentReports,
  },
  'GET /v1/content-reports/health': {
    query: NO_QUERY,
    limit: { requests: 60, perSeconds: 60 },
    whenUncounted: 'refuse',
    handle: contentReportsHealth,
  },
  'POST /v1/devices': {
    query: NO_QUERY,
    // Registration makes a new player each time: a few per hour per network.
    limit: { requests: 10, perSeconds: 3600 },
    whenUncounted: 'refuse',
    handle: devices,
  },
  // A device asks for a pairing only when its player adds a device (#169):
  // 5 an hour per device, 30 an hour per network for many devices behind
  // one address.
  'POST /v1/pairings': {
    query: NO_QUERY,
    limit: { requests: 30, perSeconds: 3600 },
    deviceLimit: { requests: 5, perSeconds: 3600 },
    whenUncounted: 'refuse',
    handle: pairings,
  },
  // A new device claims a pairing once, with no token of its own (#169): 10
  // an hour per network. A guess cannot succeed (a 256-bit token), so the
  // limit only bounds the work a sender can make.
  'POST /v1/pairings/claim': {
    query: NO_QUERY,
    limit: { requests: 10, perSeconds: 3600 },
    whenUncounted: 'refuse',
    handle: claim,
  },
  // Made when a player adds a device that has no camera (#170): the same
  // limits as a QR pairing, per network and per device.
  'POST /v1/pairings/code': {
    query: NO_QUERY,
    limit: { requests: 30, perSeconds: 3600 },
    deviceLimit: { requests: 5, perSeconds: 3600 },
    whenUncounted: 'refuse',
    handle: codePairing,
  },
  // A 6-digit code can be guessed, so claims are held per network (an IPv6
  // network by its /48) and failed claims across every network, and one over
  // either limit answers as an unknown code does (#170 AC2; Shyden,
  // 2026-12-27).
  'POST /v1/pairings/code/claim': {
    query: NO_QUERY,
    limit: CODE_CLAIM_LIMIT,
    v6Bits: 48,
    failureLimit: { ...CODE_FAILURE_LIMIT, requests: 1_000_000 },
    whenLimited: unknownCode,
    whenUncounted: 'refuse',
    handle: codeClaim,
  },
  'GET /v1/saves': {
    query: saveQuery,
    limit: { requests: 60, perSeconds: 60 },
    deviceLimit: DEVICE_LIMIT,
    whenUncounted: 'refuse',
    handle: saveRoute((_request, playerId, course, store) =>
      getSave(playerId, course, store),
    ),
  },
  // A device pushes at most every 30 s while played (spec §6.6), so 60 a
  // minute per network leaves room for many devices behind one address.
  'PUT /v1/saves': {
    query: saveQuery,
    limit: { requests: 60, perSeconds: 60 },
    deviceLimit: DEVICE_LIMIT,
    whenUncounted: 'refuse',
    handle: saveRoute((request, playerId, course, store) =>
      putSave(request, playerId, course, store, Date.now()),
    ),
  },
  'GET /v1/saves/versions': {
    query: saveQuery,
    limit: { requests: 60, perSeconds: 60 },
    deviceLimit: DEVICE_LIMIT,
    whenUncounted: 'refuse',
    handle: saveRoute((_request, playerId, course, store) =>
      listVersions(playerId, course, store),
    ),
  },
  'GET /v1/staff/content-reports': {
    query: NO_QUERY,
    limit: { requests: 60, perSeconds: 60 },
    whenUncounted: 'refuse',
    staff: true,
    handle: staffReports,
  },
  'POST /v1/staff/content-reports/:id/resolve': {
    query: NO_QUERY,
    limit: { requests: 60, perSeconds: 60 },
    whenUncounted: 'refuse',
    staff: true,
    handle: resolveReport,
  },
};

/** A listed route's key: its method, a space, its path. */
export type RouteKey = keyof typeof ROUTES;

/** A listed path, what it matches (`:id` is one path segment), and its route for each method. */
interface PathMatcher {
  readonly pattern: RegExp;
  readonly routes: Map<string, RouteKey>;
}

const MATCHERS: readonly PathMatcher[] = [
  ...(Object.keys(ROUTES) as RouteKey[])
    .reduce((byPath, key) => {
      const [method = '', path = ''] = key.split(' ');
      const matcher = byPath.get(path) ?? {
        pattern: new RegExp(`^${path.replace(':id', '([^/]+)')}$`),
        routes: new Map<string, RouteKey>(),
      };
      matcher.routes.set(method, key);
      return byPath.set(path, matcher);
    }, new Map<string, PathMatcher>())
    .values(),
];

/** The routes listed for a path, by method, and its id; or undefined. */
function listedFor(
  pathname: string,
): { routes: Map<string, RouteKey>; id: string } | undefined {
  for (const { pattern, routes } of MATCHERS) {
    const match = pattern.exec(pathname);
    if (match !== null) return { routes, id: match[1] ?? '' };
  }
  return undefined;
}

/** What the router counts with: D1, the clock and the runtime's comparison by default. */
export interface RouteOptions {
  readonly counts?: Counts;
  readonly now?: () => number;
  readonly equal?: Equal;
  /** The Access team's keys; fetched from the team by default. */
  readonly staffKeys?: JWTVerifyGetKey;
  /**
   * The window a failure cap last logged its refusals in, so each window is
   * logged once per Worker instance (#1429); kept per instance by default.
   */
  readonly capLogged?: Set<number>;
}

/**
 * The key a request is counted under: the keyed hash of its network
 * (#164 AC2). An address that is not one counts under one shared network.
 */
async function requestKey(
  request: Request,
  secret: string,
  doorSecret: string | undefined,
  equal: Equal,
  v6Bits: 48 | 64,
): Promise<string> {
  const address = await clientAddressOf(request, doorSecret, equal);
  const network = networkOf(address ?? '', v6Bits) ?? 'unknown';
  return networkKey(network, secret);
}

/** The refusal a staff route gives this request, or undefined to go on. */
async function staffRefusal(
  request: Request,
  { ACCESS_TEAM: team = '', ACCESS_AUD: audience = '' }: SyncEnv,
  keys: JWTVerifyGetKey | undefined,
): Promise<Response | undefined> {
  if (team === '' || audience === '')
    return json(
      {
        error: 'not_configured',
        missing: team === '' ? 'ACCESS_TEAM' : 'ACCESS_AUD',
      },
      500,
    );
  return (await isStaff(request, { team, audience }, keys))
    ? undefined
    : json({ error: 'unauthorised' }, 401);
}

/** The failure-cap windows this Worker instance has logged (#1429). */
const CAP_LOGGED = new Set<number>();

/** The refusal a request over a limit gets: 429 and the seconds to wait. */
const tooMany = (wait: number) =>
  json({ error: 'too_many_requests' }, 429, { 'retry-after': String(wait) });

/**
 * Serves a request through the table: 404, 405, then the route's limit (429
 * with Retry-After, or the route's own `whenLimited` answer), on a device route its token (401) and the device's own
 * limit (429), 401 on a staff route, 422, or the route's answer. A
 * request is counted before its input is checked, so refused input still
 * counts.
 */
export async function route(
  request: Request,
  env: SyncEnv,
  options: RouteOptions = {},
): Promise<Response> {
  const url = new URL(request.url);
  const found = listedFor(url.pathname);
  if (found === undefined) return json({ error: 'not_found' }, 404);
  const { routes, id } = found;
  const key = routes.get(request.method);
  if (key === undefined)
    return json({ error: 'method_not_allowed' }, 405, {
      allow: [...routes.keys()].sort((a, b) => a.localeCompare(b)).join(', '),
    });
  const listed = ROUTES[key];
  if (env.RATE_KEY === undefined || env.RATE_KEY.length === 0)
    return json({ error: 'not_configured', missing: 'RATE_KEY' }, 500);
  const {
    counts = d1Counts(env.DB),
    now = Date.now,
    equal = workerEqual,
    staffKeys,
    capLogged = CAP_LOGGED,
  } = options;
  const counted = await requestKey(
    request,
    env.RATE_KEY,
    env.DOOR_SECRET,
    equal,
    listed.v6Bits ?? 64,
  );
  const failures = listed.failureLimit;
  const failed = `${key} failed`;
  const everyNetwork =
    failures === undefined
      ? ''
      : await networkKey('every-network', env.RATE_KEY);
  let wait: number | undefined;
  let reserved: number | undefined;
  try {
    wait = await checkLimit(counts, key, counted, listed.limit, now());
    if (wait === undefined && failures !== undefined) {
      const at = now();
      wait = await checkLimit(counts, failed, everyNetwork, failures, at);
      reserved = windowOf(at, failures.perSeconds).end;
    }
  } catch (error) {
    // The cause goes to the Worker logs; the answer says only `unavailable`.
    console.error('limit: the request count failed', error);
    if (listed.whenUncounted === 'refuse')
      return json({ error: 'unavailable' }, 503);
  }
  if (wait !== undefined) {
    if (reserved !== undefined) {
      await counts.release(failed, everyNetwork, reserved);
      // So an attack that blocks honest claims is seen (#1429): the route and
      // the window only, never an address, network or code.
      if (!capLogged.has(reserved)) {
        capLogged.clear();
        capLogged.add(reserved);
        console.warn(
          `limit: ${key} reached its failure cap; refused until ${new Date(reserved * 1000).toISOString()}`,
        );
      }
    }
    return listed.whenLimited?.() ?? tooMany(wait);
  }
  const response = await served(request, env, url, id, key, {
    counts,
    now,
    staffKeys,
    rateKey: env.RATE_KEY,
  });
  if (reserved !== undefined && response.status !== 401)
    await counts.release(failed, everyNetwork, reserved);
  return response;
}

/**
 * A request within its route's limits: on a device route its token (401) and
 * the device's own limit (429), 401 on a staff route, 422, or the route's
 * answer.
 */
async function served(
  request: Request,
  env: SyncEnv,
  url: URL,
  id: string,
  key: RouteKey,
  {
    counts,
    now,
    staffKeys,
    rateKey,
  }: {
    counts: Counts;
    now: () => number;
    staffKeys: JWTVerifyGetKey | undefined;
    rateKey: string;
  },
): Promise<Response> {
  const listed = ROUTES[key];
  let playerId = '';
  if (listed.deviceLimit !== undefined) {
    const device = await authenticate(
      request.headers.get('authorization'),
      findPlayer(env),
    );
    if (!device.ok) return device.response;
    let deviceWait: number | undefined;
    try {
      deviceWait = await checkLimit(
        counts,
        key,
        await deviceKey(device.tokenHash, rateKey),
        listed.deviceLimit,
        now(),
      );
    } catch (error) {
      // Every device route reads or writes saves, so none runs uncounted.
      console.error('limit: the device count failed', error);
      return json({ error: 'unavailable' }, 503);
    }
    if (deviceWait !== undefined) return tooMany(deviceWait);
    playerId = device.playerId;
  }
  if (listed.staff === true) {
    const refusal = await staffRefusal(request, env, staffKeys);
    if (refusal !== undefined) return refusal;
  }
  const query = readQuery(url, listed.query);
  if (!query.ok) return query.response;
  return listed.handle(request, env, id, playerId);
}
