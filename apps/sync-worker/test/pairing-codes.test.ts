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
