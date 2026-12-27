import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { SAVE_MAX_BYTES } from '../src/saves';
import { throughDoor } from './door';
import { onOwnConnection } from './own-connection';
import { migrated, SYNC } from './server';

/**
 * The cloud save (#166; spec §6.6, §6.7) through the built Worker on a real
 * local D1 (#506): a device stores its sealed save and fetches it, each
 * version one above the last, the last five kept, two writers on one base
 * version never both winning. The Worker stores bytes it never opens (AC5),
 * so these tests send random ones.
 */
const server = createWorkerServer(SYNC);

let db: D1Database;

beforeAll(async () => {
  db = await migrated(server);
});

// Every test registers devices (10 an hour per network, #164 AC2) and sends
// several requests, so each starts from no counts.
beforeEach(async () => {
  await db.prepare('DELETE FROM rate_counts').run();
});

afterAll(async () => {
  await server.close();
});

const BASE = 'https://sync.test/v1/saves';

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

const put = (
  token: string,
  precondition: Record<string, string>,
  body: Uint8Array,
  course = 'en-id',
) =>
  server.fetch(
    `${BASE}?course=${course}`,
    throughDoor({
      method: 'PUT',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/octet-stream',
        ...precondition,
      },
      body,
    }),
  );

const get = (token: string, path = '', course = 'en-id') =>
  server.fetch(
    `${BASE}${path}?course=${course}`,
    throughDoor({ headers: { authorization: `Bearer ${token}` } }),
  );

/** The versions D1 holds for a player's save, oldest first, with their bytes. */
async function heldVersions(
  playerId: string,
  course = 'en-id',
): Promise<{ version: number; bytes: Buffer }[]> {
  const { results } = await db
    .prepare(
      `SELECT v.version AS version, v.ciphertext AS ciphertext
       FROM save_versions v JOIN saves s ON s.id = v.save_id
       WHERE s.player_id = ? AND s.course = ? ORDER BY v.version`,
    )
    .bind(playerId, course)
    .all<{ version: number; ciphertext: ArrayBuffer }>();
  return results.map(({ version, ciphertext }) => ({
    version,
    bytes: Buffer.from(ciphertext),
  }));
}

const currentVersion = async (playerId: string, course = 'en-id') =>
  (
    await db
      .prepare('SELECT version FROM saves WHERE player_id = ? AND course = ?')
      .bind(playerId, course)
      .first<{ version: number }>()
  )?.version ?? null;

describe('a device’s save through the Worker and D1 (#166)', () => {
  it('stores the first version, returns its bytes untouched, rises by one on each write and keeps the last five', async () => {
    const { token, playerId } = await newDevice();
    const sent = Array.from(
      { length: 7 },
      () => new Uint8Array(randomBytes(4_000)),
    );
    const first = await put(
      token,
      { 'if-none-match': '*' },
      sent[0] ?? new Uint8Array(),
    );
    const firstAnswer = [
      first.status,
      first.headers.get('etag'),
      await first.json(),
    ];
    const fetched = await get(token);
    const fetchedAnswer = [
      fetched.status,
      fetched.headers.get('etag'),
      fetched.headers.get('content-type'),
      Buffer.from(await fetched.arrayBuffer()).equals(
        Buffer.from(sent[0] ?? []),
      ),
    ];
    const later: unknown[] = [];
    for (let version = 2; version <= 7; version += 1) {
      const response = await put(
        token,
        { 'if-match': `"${String(version - 1)}"` },
        sent[version - 1] ?? new Uint8Array(),
      );
      later.push([response.status, await response.json()]);
    }
    const listed = await get(token, '/versions');
    const listedBody = (await listed.json()) as { versions: unknown[] };
    expect({
      firstAnswer,
      fetchedAnswer,
      later,
      listedStatus: listed.status,
      listedVersions: listedBody.versions,
      held: await heldVersions(playerId),
      current: await currentVersion(playerId),
    }).toEqual({
      firstAnswer: [201, '"1"', { version: 1 }],
      fetchedAnswer: [200, '"1"', 'application/octet-stream', true],
      later: [2, 3, 4, 5, 6, 7].map((version) => [200, { version }]),
      listedStatus: 200,
      listedVersions: [7, 6, 5, 4, 3].map((version) => ({
        version,
        createdAt: expect.any(Number) as unknown,
        bytes: 4_000,
      })),
      held: [3, 4, 5, 6, 7].map((version) => ({
        version,
        bytes: Buffer.from(sent[version - 1] ?? []),
      })),
      current: 7,
    });
  });

  it('answers a write on an old version with 409 and the current one, changing nothing in D1', async () => {
    const { token, playerId } = await newDevice();
    await put(
      token,
      { 'if-none-match': '*' },
      new Uint8Array(randomBytes(100)),
    );
    await put(token, { 'if-match': '"1"' }, new Uint8Array(randomBytes(100)));
    const before = await heldVersions(playerId);
    const stale = await put(
      token,
      { 'if-match': '"1"' },
      new Uint8Array(randomBytes(100)),
    );
    expect({
      status: stale.status,
      body: await stale.json(),
      held: await heldVersions(playerId),
      current: await currentVersion(playerId),
    }).toEqual({
      status: 409,
      body: { error: 'version_conflict', version: 2 },
      held: before,
      current: 2,
    });
  });

  it('lets exactly one of two writers on the same version win, and one of two first saves', async () => {
    const { token, playerId } = await newDevice();
    const firsts = await Promise.all([
      put(token, { 'if-none-match': '*' }, new Uint8Array(randomBytes(200))),
      put(token, { 'if-none-match': '*' }, new Uint8Array(randomBytes(200))),
    ]);
    const afterFirsts = (await heldVersions(playerId)).map(
      ({ version }) => version,
    );
    const updates = await Promise.all([
      put(token, { 'if-match': '"1"' }, new Uint8Array(randomBytes(200))),
      put(token, { 'if-match': '"1"' }, new Uint8Array(randomBytes(200))),
    ]);
    expect({
      firsts: firsts.map(({ status }) => status).sort(),
      afterFirsts,
      updates: updates.map(({ status }) => status).sort(),
      held: (await heldVersions(playerId)).map(({ version }) => version),
      current: await currentVersion(playerId),
    }).toEqual({
      firsts: [201, 409],
      afterFirsts: [1],
      updates: [200, 409],
      held: [1, 2],
      current: 2,
    });
  });

  it('stores a save of exactly the largest size and answers one byte more with 413, storing nothing (AC4)', async () => {
    const { token, playerId } = await newDevice();
    // On a connection of its own: one refused before its body is read may
    // be dropped under the next request (#1352).
    const { url } = await server.listen();
    const over = await onOwnConnection(new URL('/v1/saves?course=en-id', url), {
      method: 'PUT',
      headers: throughDoor({
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/octet-stream',
          'if-none-match': '*',
        },
      }).headers,
      body: new Uint8Array(randomBytes(SAVE_MAX_BYTES + 1)),
    });
    const overAnswer = [
      over.status,
      JSON.parse(over.body) as unknown,
      await currentVersion(playerId),
    ];
    const largest = await put(
      token,
      { 'if-none-match': '*' },
      new Uint8Array(randomBytes(SAVE_MAX_BYTES)),
    );
    expect({
      overAnswer,
      largest: largest.status,
      held: (await heldVersions(playerId)).map(({ bytes }) => bytes.length),
    }).toEqual({
      overAnswer: [413, { error: 'too_large' }, null],
      largest: 201,
      held: [SAVE_MAX_BYTES],
    });
  });

  it('shows a save only to its own player’s devices, and to none without a live token', async () => {
    const owner = await newDevice();
    const other = await newDevice();
    const revoked = await newDevice();
    await put(
      owner.token,
      { 'if-none-match': '*' },
      new Uint8Array(randomBytes(50)),
    );
    await db
      .prepare('UPDATE devices SET revoked_at = ? WHERE player_id = ?')
      .bind(Date.now(), revoked.playerId)
      .run();
    const noToken = await server.fetch(`${BASE}?course=en-id`, throughDoor());
    expect({
      otherPlayer: (await get(other.token)).status,
      otherCourse: (await get(owner.token, '', 'id-en')).status,
      noToken: noToken.status,
      revoked: [
        (await get(revoked.token)).status,
        (await put(revoked.token, { 'if-none-match': '*' }, new Uint8Array(1)))
          .status,
      ],
      revokedSaves: await currentVersion(revoked.playerId),
    }).toEqual({
      otherPlayer: 404,
      otherCourse: 404,
      noToken: 401,
      revoked: [401, 401],
      revokedSaves: null,
    });
  });
});
