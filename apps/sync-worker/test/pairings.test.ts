import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { throughDoor } from './door';
import { migrated, SYNC } from './server';

/**
 * Pairing by QR (#169; spec §6.6) through the built Worker on a real local
 * D1 (AC5): a device asks for a one-time pairing token, and D1 keeps only
 * its hash, never a save key, and no pairing whose time is up.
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

const PAIRINGS = 'https://sync.test/v1/pairings';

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

/** Every pairing D1 holds, as plain values. */
async function heldPairings() {
  const { results } = await db
    .prepare(
      `SELECT player_id, kind, secret_hash, save_key, attempts, expires_at, created_at
       FROM pairings ORDER BY created_at`,
    )
    .all<{
      player_id: string;
      kind: string;
      secret_hash: ArrayBuffer;
      save_key: ArrayBuffer | null;
      attempts: number;
      expires_at: number;
      created_at: number;
    }>();
  return results.map((row) => ({
    playerId: row.player_id,
    kind: row.kind,
    secretHash: Buffer.from(row.secret_hash).toString('hex'),
    saveKey: row.save_key,
    attempts: row.attempts,
    expiresAt: row.expires_at,
    lasts: row.expires_at - row.created_at,
  }));
}

describe('a QR pairing through the Worker and D1 (#169)', () => {
  it('is made for the device’s player, kept only as a hash with no save key, and clears pairings whose time is up', async () => {
    const device = await newDevice();
    // A pairing whose time ran out a moment ago, as an old one would be.
    await db
      .prepare(
        `INSERT INTO pairings (id, player_id, kind, secret_hash, expires_at, created_at)
         VALUES ('old', ?, 'qr', ?, ?, ?)`,
      )
      .bind(
        device.playerId,
        new Uint8Array(randomBytes(32)),
        Date.now() - 1,
        Date.now() - 600_001,
      )
      .run();
    const refused = await server.fetch(
      PAIRINGS,
      throughDoor({ method: 'POST', body: '{}' }),
    );
    const refusedHeld = (await heldPairings()).length;
    const made = await server.fetch(
      PAIRINGS,
      throughDoor({
        method: 'POST',
        headers: {
          authorization: `Bearer ${device.token}`,
          'content-type': 'application/json',
        },
        body: '{}',
      }),
    );
    const body = (await made.json()) as {
      pairingToken: string;
      expiresAt: number;
    };
    expect({
      refused: refused.status,
      refusedHeld,
      status: made.status,
      token: /^[\w-]{43}$/.test(body.pairingToken),
      held: await heldPairings(),
    }).toEqual({
      refused: 401,
      refusedHeld: 1,
      status: 201,
      token: true,
      held: [
        {
          playerId: device.playerId,
          kind: 'qr',
          secretHash: createHash('sha256')
            .update(body.pairingToken)
            .digest('hex'),
          saveKey: null,
          attempts: 0,
          expiresAt: body.expiresAt,
          lasts: 600_000,
        },
      ],
    });
  });

  it('refuses a save key sent with the request, storing nothing (AC1)', async () => {
    const device = await newDevice();
    const before = (await heldPairings()).length;
    const response = await server.fetch(
      PAIRINGS,
      throughDoor({
        method: 'POST',
        headers: {
          authorization: `Bearer ${device.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ saveKey: randomBytes(32).toString('base64') }),
      }),
    );
    expect([
      response.status,
      await response.json(),
      (await heldPairings()).length - before,
    ]).toEqual([422, { error: 'invalid_field', field: 'saveKey' }, 0]);
  });
});
