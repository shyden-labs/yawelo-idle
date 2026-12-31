import { describe, expect, it } from 'vitest';
import {
  getSave,
  listVersions,
  putSave,
  SAVE_MAX_BYTES,
} from '../../apps/sync-worker/src/saves';
import { memorySaves } from './memory-saves';

/**
 * What the save routes answer (#166; spec §6.6), over saves kept in memory.
 * By the time a handler runs, the router has found the player from the
 * device token and checked the course. Real D1 (the five kept versions, two
 * writers at once) is tested against the built Worker in
 * apps/sync-worker/test/saves.test.ts.
 */
const PLAYER = 'player-a';
const AT = Date.UTC(2026, 11, 27, 4, 0, 0);

/** `length` bytes of `value`: not a sealed save, which the Worker never checks (AC5). */
const filled = (length: number, value = 0xab) =>
  new Uint8Array(length).fill(value);

type Store = ReturnType<typeof memorySaves>;

const sendPut = (
  store: Store,
  headers: Record<string, string>,
  body: Uint8Array = filled(64),
) =>
  putSave(
    new Request('https://sync.test/v1/saves?course=id-en', {
      method: 'PUT',
      headers,
      body,
    }),
    PLAYER,
    'id-en',
    store,
    AT,
  );

/** A store holding versions 1 to `newest` of the id-en save, version n's bytes all n. */
async function storeAt(newest: number): Promise<Store> {
  const store = memorySaves();
  await store.create(PLAYER, 'id-en', filled(64, 1), AT);
  for (let version = 2; version <= newest; version += 1)
    await store.update(PLAYER, 'id-en', version - 1, filled(64, version), AT);
  return store;
}

const versionsIn = (store: Store) =>
  store.stored(PLAYER, 'id-en').map(({ version }) => version);

async function read(response: Response) {
  return {
    status: response.status,
    etag: response.headers.get('etag'),
    cacheControl: response.headers.get('cache-control'),
    body: await response.json(),
  };
}

describe('PUT /v1/saves (#166 AC1, AC3, AC4)', () => {
  it('stores the first version under If-None-Match: *, answering 201 with version 1 in body and ETag', async () => {
    const store = memorySaves();
    const sent = filled(80, 0x5c);
    const response = await sendPut(store, { 'if-none-match': '*' }, sent);
    expect([
      await read(response),
      store.stored(PLAYER, 'id-en').map(({ version, bytes }) => ({
        version,
        bytes,
      })),
    ]).toEqual([
      {
        status: 201,
        etag: '"1"',
        cacheControl: 'no-store',
        body: { version: 1 },
      },
      [{ version: 1, bytes: sent }],
    ]);
  });

  it('stores the next version under If-Match naming the current one, answering 200', async () => {
    const store = await storeAt(4);
    const response = await sendPut(store, { 'if-match': '"4"' });
    expect([await read(response), versionsIn(store)]).toEqual([
      {
        status: 200,
        etag: '"5"',
        cacheControl: 'no-store',
        body: { version: 5 },
      },
      [1, 2, 3, 4, 5],
    ]);
  });

  it('answers If-Match naming an older version with 409 and the current one, storing nothing', async () => {
    const store = await storeAt(3);
    const response = await sendPut(store, { 'if-match': '"2"' });
    expect([await read(response), versionsIn(store)]).toEqual([
      {
        status: 409,
        etag: null,
        cacheControl: 'no-store',
        body: { error: 'version_conflict', version: 3 },
      },
      [1, 2, 3],
    ]);
  });

  it('answers If-None-Match: * with 409 and the current version when a save is there, storing nothing', async () => {
    const store = await storeAt(2);
    const response = await sendPut(store, { 'if-none-match': '*' });
    expect([response.status, await response.json(), versionsIn(store)]).toEqual(
      [409, { error: 'version_conflict', version: 2 }, [1, 2]],
    );
  });

  it('answers If-Match with 409 and a null version when there is no save yet', async () => {
    const store = memorySaves();
    const response = await sendPut(store, { 'if-match': '"1"' });
    expect([response.status, await response.json(), versionsIn(store)]).toEqual(
      [409, { error: 'version_conflict', version: null }, []],
    );
  });

  it('answers a write with neither If-Match nor If-None-Match with 428, storing nothing', async () => {
    const store = memorySaves();
    const response = await sendPut(store, {});
    expect([response.status, await response.json(), versionsIn(store)]).toEqual(
      [428, { error: 'precondition_required' }, []],
    );
  });

  it.each([
    ['a weak tag', { 'if-match': 'W/"1"' }, 'if-match'],
    ['a version without quotes', { 'if-match': '1' }, 'if-match'],
    ['version 0', { 'if-match': '"0"' }, 'if-match'],
    ['a version with a leading zero', { 'if-match': '"07"' }, 'if-match'],
    ['a list of tags', { 'if-match': '"1", "2"' }, 'if-match'],
    ['the any-version star', { 'if-match': '*' }, 'if-match'],
    [
      'a version past exact counting',
      { 'if-match': '"9007199254740992"' },
      'if-match',
    ],
    ['a tag in If-None-Match', { 'if-none-match': '"1"' }, 'if-none-match'],
    [
      'both headers at once',
      { 'if-match': '"1"', 'if-none-match': '*' },
      'if-match',
    ],
  ])(
    'refuses %s with 422 naming the header, storing nothing',
    async (_case, headers, field) => {
      const store = memorySaves();
      const response = await sendPut(store, headers);
      expect([
        response.status,
        await response.json(),
        versionsIn(store),
      ]).toEqual([422, { error: 'invalid_field', field }, []]);
    },
  );

  it('stores a save of exactly the largest size (AC4)', async () => {
    const store = memorySaves();
    const response = await sendPut(
      store,
      { 'if-none-match': '*' },
      filled(SAVE_MAX_BYTES),
    );
    expect([
      response.status,
      store.stored(PLAYER, 'id-en').map(({ bytes }) => bytes.byteLength),
    ]).toEqual([201, [SAVE_MAX_BYTES]]);
  });

  it('answers a save one byte over the largest size with 413, storing nothing (AC4)', async () => {
    const store = memorySaves();
    const response = await sendPut(
      store,
      { 'if-none-match': '*' },
      filled(SAVE_MAX_BYTES + 1),
    );
    expect([response.status, await response.json(), versionsIn(store)]).toEqual(
      [413, { error: 'too_large' }, []],
    );
  });

  it('answers a write with no bytes with 400, storing nothing', async () => {
    const store = memorySaves();
    const response = await sendPut(
      store,
      { 'if-none-match': '*' },
      new Uint8Array(),
    );
    expect([response.status, await response.json(), versionsIn(store)]).toEqual(
      [400, { error: 'invalid_body' }, []],
    );
  });
});

describe('GET /v1/saves (#166 AC2, AC5)', () => {
  it('answers 200 with the current version’s bytes as stored, its version as the ETag', async () => {
    const response = await getSave(PLAYER, 'id-en', await storeAt(3));
    expect([
      response.status,
      response.headers.get('etag'),
      response.headers.get('content-type'),
      response.headers.get('cache-control'),
      new Uint8Array(await response.arrayBuffer()),
    ]).toEqual([
      200,
      '"3"',
      'application/octet-stream',
      'no-store',
      filled(64, 3),
    ]);
  });

  it('answers 404 when the player has no save for that course', async () => {
    const response = await getSave(PLAYER, 'en-id', await storeAt(1));
    expect([
      response.status,
      response.headers.get('cache-control'),
      await response.json(),
    ]).toEqual([404, 'no-store', { error: 'not_found' }]);
  });
});

describe('GET /v1/saves/versions (#166 AC2)', () => {
  it('lists the kept versions newest first, each with its time and size and never its bytes', async () => {
    const response = await listVersions(PLAYER, 'id-en', await storeAt(8));
    expect([
      response.status,
      response.headers.get('cache-control'),
      await response.json(),
    ]).toEqual([
      200,
      'no-store',
      {
        versions: [8, 7, 6, 5, 4].map((version) => ({
          version,
          createdAt: AT,
          bytes: 64,
        })),
      },
    ]);
  });

  it('lists no versions when the player has no save for that course', async () => {
    const response = await listVersions(PLAYER, 'en-id', memorySaves());
    expect([response.status, await response.json()]).toEqual([
      200,
      { versions: [] },
    ]);
  });
});
