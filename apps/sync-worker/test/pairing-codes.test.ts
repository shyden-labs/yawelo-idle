import type { D1Database } from '@cloudflare/workers-types';
import { createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_CLIENT_HEADER } from '../../door/worker/door';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { SECRETS, throughDoor } from './door';
import { migrated, SYNC } from './server';

/**
 * Pairing by 6-digit code (#170; spec §6.6, §15) through the built Worker on
 * a real local D1: a device uploads its save key bound to a code, D1 keeps
 * the code only as its keyed hash, and a new device claims both once (AC1,
 * AC3). Expired codes go with the next pairing made (AC4), and claims are
 * held per network (AC2).
 */
const server = createWorkerServer(SYNC);

let db: D1Database;

beforeAll(async () => {
  db = await migrated(server);
});

beforeEach(async () => {
  await db.prepare('DELETE FROM rate_counts').run();
});

afterAll(async () => {
  await server.close();
});

const CODES = 'https://sync.test/v1/pairings/code';
const CLAIMS = 'https://sync.test/v1/pairings/code/claim';

/** The keyed hash D1 should hold for `code`, made here the way RFC 2104 defines it. */
const keyed = (code: string) =>
  createHmac('sha256', SECRETS.RATE_KEY)
    .update(`pairing-code:${code}`)
    .digest('hex');

/** A new device's token and its player, from a real registration. */
async function newDevice(): Promise<{ token: string; playerId: string }> {
  const response = await server.fetch(
    'https://sync.test/v1/devices',
    throughDoor({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }),
  );
  if (response.status !== 201)
    throw new Error(`registration answered ${String(response.status)}`);
  return (await response.json()) as { token: string; playerId: string };
}

/** Uploads `saveKey` for `device`; the code and when it expires. */
async function upload(device: { token: string }, saveKey: string) {
  const response = await server.fetch(
    CODES,
    throughDoor({
      method: 'POST',
      headers: {
        authorization: `Bearer ${device.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ saveKey }),
    }),
  );
  if (response.status !== 201)
    throw new Error(`the upload answered ${String(response.status)}`);
  return (await response.json()) as { code: string; expiresAt: number };
}

/** A claim of `code` from the network of `address`. */
const claim = (code: string, address = '198.51.100.7') =>
  server.fetch(
    CLAIMS,
    throughDoor({
      method: 'POST',
      headers: {
        [DOOR_CLIENT_HEADER]: address,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code }),
    }),
  );

/** The code pairings D1 holds for `playerId`, as plain values. */
async function codesOf(playerId: string) {
  const { results } = await db
    .prepare(
      `SELECT secret_hash, save_key, expires_at, created_at FROM pairings
       WHERE player_id = ? AND kind = 'code' ORDER BY created_at`,
    )
    .bind(playerId)
    .all<{
      secret_hash: ArrayBuffer;
      save_key: ArrayBuffer;
      expires_at: number;
      created_at: number;
    }>();
  return results.map((row) => ({
    secretHash: Buffer.from(row.secret_hash).toString('hex'),
    saveKey: Buffer.from(row.save_key).toString('base64url'),
    lasts: row.expires_at - row.created_at,
  }));
}

/** How many devices `playerId` has. */
async function devicesOf(playerId: string): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM devices WHERE player_id = ?')
    .bind(playerId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Puts an expired code pairing straight into D1, as an unclaimed old one would be. */
async function expiredCode(playerId: string, code: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO pairings (id, player_id, kind, secret_hash, save_key, expires_at, created_at)
       VALUES (?, ?, 'code', ?, ?, ?, ?)`,
    )
    .bind(
      `expired-${code}`,
      playerId,
      new Uint8Array(Buffer.from(keyed(code), 'hex')),
      new Uint8Array(randomBytes(32)),
      Date.now() - 1,
      Date.now() - 600_001,
    )
    .run();
}

describe('a code pairing through the Worker and D1 (#170 AC1, AC4)', () => {
  it('keeps the code only as its keyed hash with the save key, for 10 minutes, and clears an expired code never claimed', async () => {
    const device = await newDevice();
    await expiredCode(device.playerId, '000001');
    const saveKey = randomBytes(32).toString('base64url');
    const made = await upload(device, saveKey);
    expect({
      code: /^\d{6}$/.test(made.code),
      held: await codesOf(device.playerId),
    }).toEqual({
      code: true,
      held: [{ secretHash: keyed(made.code), saveKey, lasts: 600_000 }],
    });
  });
});

describe('claiming a code pairing through the Worker and D1 (#170 AC1, AC3)', () => {
  it('gives the new device its own token and the save key once, deletes the pairing, and answers a second claim with the one 401', async () => {
    const device = await newDevice();
    const saveKey = randomBytes(32).toString('base64url');
    const { code } = await upload(device, saveKey);
    const first = await claim(code);
    const body = (await first.json()) as {
      playerId: string;
      token: string;
      saveKey: string;
    };
    const heldAfter = await codesOf(device.playerId);
    const second = await claim(code);
    expect({
      status: first.status,
      cache: first.headers.get('cache-control'),
      playerId: body.playerId,
      saveKey: body.saveKey,
      newToken: /^[\w-]{43}$/.test(body.token) && body.token !== device.token,
      heldAfter,
      devices: await devicesOf(device.playerId),
      second: [second.status, await second.json()],
    }).toEqual({
      status: 201,
      cache: 'no-store',
      playerId: device.playerId,
      saveKey,
      newToken: true,
      heldAfter: [],
      devices: 2,
      second: [401, { error: 'unauthorised' }],
    });
  });

  it('answers an expired code with the one 401, deletes it, and adds no device', async () => {
    const device = await newDevice();
    await expiredCode(device.playerId, '000002');
    const response = await claim('000002');
    expect({
      status: response.status,
      body: await response.json(),
      held: await codesOf(device.playerId),
      devices: await devicesOf(device.playerId),
    }).toEqual({
      status: 401,
      body: { error: 'unauthorised' },
      held: [],
      devices: 1,
    });
  });
});

describe('claims by code are held per network (#170 AC2)', () => {
  it('refuses a live code from a network past five claims in 10 minutes exactly as an unknown code, keeps the code, and still serves it to another network', async () => {
    const device = await newDevice();
    const saveKey = randomBytes(32).toString('base64url');
    const { code } = await upload(device, saveKey);
    const wrong: number[] = [];
    for (let guess = 0; guess < 5; guess += 1)
      wrong.push(
        (await claim(`99999${String(guess)}`, '198.51.100.20')).status,
      );
    const limited = await claim(code, '198.51.100.21');
    const limitedBody: unknown = await limited.json();
    const heldAfterLimited = (await codesOf(device.playerId)).length;
    const other = await claim(code, '203.0.113.40');
    const otherBody = (await other.json()) as { saveKey: string };
    expect({
      wrong,
      limited: [limited.status, limitedBody],
      retryAfter: limited.headers.get('retry-after'),
      heldAfterLimited,
      other: other.status,
      otherSaveKey: otherBody.saveKey === saveKey,
    }).toEqual({
      wrong: [401, 401, 401, 401, 401],
      limited: [401, { error: 'unauthorised' }],
      retryAfter: null,
      heldAfterLimited: 1,
      other: 201,
      otherSaveKey: true,
    });
  });
});

/** The route and key D1 counts failed code claims under, across every network (#170). */
const FAILED_ROUTE = 'POST /v1/pairings/code/claim failed';
const FAILED_KEY = createHmac('sha256', SECRETS.RATE_KEY)
  .update('every-network')
  .digest('hex');

/** The end of the 10-minute window that now falls in, in seconds. */
const windowEnd = () => (Math.floor(Date.now() / 1000 / 600) + 1) * 600;

/** The failed claims D1 holds across every network in this window. */
async function failedClaims(): Promise<number> {
  const row = await db
    .prepare(
      'SELECT count FROM rate_counts WHERE route = ? AND key = ? AND window_end = ?',
    )
    .bind(FAILED_ROUTE, FAILED_KEY, windowEnd())
    .first<{ count: number }>();
  return row?.count ?? 0;
}

describe('failed claims by code are held across every network (#170)', () => {
  it('counts each wrong code once, across networks, and no right one', async () => {
    const device = await newDevice();
    const { code } = await upload(
      device,
      randomBytes(32).toString('base64url'),
    );
    const before = await failedClaims();
    await claim('999990', '198.51.100.30');
    await claim('999991', '203.0.113.31');
    const afterWrong = await failedClaims();
    const right = await claim(code, '192.0.2.32');
    expect({
      wrong: afterWrong - before,
      right: right.status,
      afterRight: (await failedClaims()) - afterWrong,
    }).toEqual({ wrong: 2, right: 201, afterRight: 0 });
  });

  it('refuses a live code from a new network as an unknown code once 1,000 claims failed in the window, and keeps the code', async () => {
    const device = await newDevice();
    const { code } = await upload(
      device,
      randomBytes(32).toString('base64url'),
    );
    await db
      .prepare(
        'INSERT INTO rate_counts (route, key, window_end, count) VALUES (?, ?, ?, 1000)',
      )
      .bind(FAILED_ROUTE, FAILED_KEY, windowEnd())
      .run();
    const refused = await claim(code, '192.0.2.50');
    expect({
      status: refused.status,
      body: await refused.json(),
      retryAfter: refused.headers.get('retry-after'),
      held: (await codesOf(device.playerId)).length,
      devices: await devicesOf(device.playerId),
    }).toEqual({
      status: 401,
      body: { error: 'unauthorised' },
      retryAfter: null,
      held: 1,
      devices: 1,
    });
  });
});

describe('claims the failure cap refuses are not counted as failures (#170)', () => {
  it('counts no claim the cap refused, of ten wrong codes sent at once with one failure left', async () => {
    await db
      .prepare(
        'INSERT INTO rate_counts (route, key, window_end, count) VALUES (?, ?, ?, 999)',
      )
      .bind(FAILED_ROUTE, FAILED_KEY, windowEnd())
      .run();
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, n) =>
        claim(`99997${String(n)}`, `192.0.2.${String(100 + n)}`),
      ),
    );
    expect({
      statuses: answers.map((answer) => answer.status),
      failed: await failedClaims(),
    }).toEqual({ statuses: new Array<number>(10).fill(401), failed: 1000 });
  });
});

describe('claims by code count an IPv6 network by its /48 (#170)', () => {
  it('holds every /64 of one /48 to the same five claims, and serves another /48', async () => {
    const device = await newDevice();
    const saveKey = randomBytes(32).toString('base64url');
    const { code } = await upload(device, saveKey);
    for (let guess = 0; guess < 5; guess += 1)
      await claim(
        `99998${String(guess)}`,
        `2001:db8:1:${String(guess + 1)}::1`,
      );
    const sameSlash48 = await claim(code, '2001:db8:1:ff::1');
    const other = await claim(code, '2001:db8:2::1');
    expect([sameSlash48.status, other.status]).toEqual([401, 201]);
  });
});

/** A guess's code: the sweep `000000`, `000001`, … an attacker would send. */
const guessed = (index: number) => String(index).padStart(6, '0');

/** The seconds left in the 10-minute window the counts are kept in. */
const secondsLeft = () => windowEnd() - Date.now() / 1000;

/**
 * The most a sweep may take: the run starts in a fresh window when less is
 * left, so all 10,000 guesses meet the same counts.
 */
const SWEEP_MARGIN_S = 120;

describe('a brute-force sweep of code claims (#170 AC5)', () => {
  // 1,250 networks (IPv6 /48s) each send 8 guesses, 10,000 in all, sweeping
  // 000000 to 009999 in one window. The live codes sit only where a limit
  // must stop the sweep: the 6th guess of each of the first 100 networks
  // (past its network's 5) and every 84th guess from 1,600 on (past the
  // 1,000 failures every network shares). Without either limit some are
  // found.
  const NETWORKS = 1250;
  const PER_NETWORK = 8;
  const behindNetworkLimit = Array.from(
    { length: 100 },
    (_, n) => n * PER_NETWORK + 5,
  );
  const behindFailureCap = Array.from({ length: 100 }, (_, m) => 1600 + m * 84);
  const LIVE = [...behindNetworkLimit, ...behindFailureCap].map(guessed);

  it('lets 10,000 guesses from 1,250 networks fail at most 1,000 times, finds no live code, and answers every one alike', async () => {
    const device = await newDevice();
    const now = Date.now();
    await db.batch(
      LIVE.map((code) =>
        db
          .prepare(
            `INSERT INTO pairings (id, player_id, kind, secret_hash, save_key, expires_at, created_at)
             VALUES (?, ?, 'code', ?, ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            device.playerId,
            Buffer.from(keyed(code), 'hex'),
            randomBytes(32),
            now + 600_000,
            now,
          ),
      ),
    );
    // A stated wait, not a retry: the sweep needs one window to itself.
    if (secondsLeft() < SWEEP_MARGIN_S)
      await new Promise((resolve) =>
        setTimeout(resolve, (secondsLeft() + 1) * 1000),
      );
    await db.prepare('DELETE FROM rate_counts').run();
    const window = windowEnd();
    const started = Date.now();
    const answers = new Set<string>();
    for (let n = 0; n < NETWORKS; n += 1)
      for (let g = 0; g < PER_NETWORK; g += 1) {
        const response = await claim(
          guessed(n * PER_NETWORK + g),
          `2001:db8:${n.toString(16)}::1`,
        );
        answers.add(
          `${String(response.status)} ${await response.text()} retry-after:${String(response.headers.get('retry-after'))}`,
        );
      }
    const took = (Date.now() - started) / 1000;
    if (windowEnd() !== window)
      throw new Error(
        `the sweep took ${took.toFixed(1)} s and crossed a window boundary, more than its ${String(SWEEP_MARGIN_S)} s margin: raise SWEEP_MARGIN_S`,
      );
    console.log(`brute-force sweep: 10,000 claims in ${took.toFixed(1)} s`);
    const held = new Set(
      (await codesOf(device.playerId)).map((row) => row.secretHash),
    );
    expect({
      failed: await failedClaims(),
      found: LIVE.filter((code) => !held.has(keyed(code))),
      devices: await devicesOf(device.playerId),
      answers: [...answers],
    }).toEqual({
      failed: 1000,
      found: [],
      devices: 1,
      answers: ['401 {"error":"unauthorised"} retry-after:null'],
    });
  });
});
