import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashToken,
  newToken,
  type RandomSource,
} from '../../apps/sync-worker/src/devices';
import {
  CODE_CLAIM_LIMIT,
  CODE_CLAIM_MAX_BYTES,
  CODE_DRAWS,
  CODE_MAX_BYTES,
  claimCodePairing,
  codeHash,
  createCodePairing,
  drawCode,
  type ClaimedCodePairing,
  type NewCodePairing,
} from '../../apps/sync-worker/src/pairing-codes';
import {
  PAIRING_TTL_MS,
  type ClaimedDevice,
} from '../../apps/sync-worker/src/pairings';

/**
 * Pairing by 6-digit code (#170; spec §6.6, §15): the pure part, run in Node
 * with the clock, randomness and D1 stood in. The routes and their D1 rows
 * are the sync Worker's harness tests (apps/sync-worker/test/pairing-codes.test.ts).
 */

/** A random source that fills every byte with `value`. */
const filled =
  (value: number): RandomSource =>
  (bytes) =>
    bytes.fill(value);

/** A random source that hands out `draws` in turn, each a 4-byte big-endian number. */
function drawing(...draws: number[]): RandomSource {
  let next = 0;
  return (bytes) => {
    const value = draws[next];
    next += 1;
    if (value === undefined) throw new Error('drew more than the test gave');
    new DataView(bytes.buffer).setUint32(0, value);
    return bytes;
  };
}

const SECRET = 'rate-key-for-tests';
const NOW = 1_000_000;
/** A save key: 32 bytes of 9, as the client sends it. */
const SAVE_KEY_BYTES = new Uint8Array(32).fill(9);
const SAVE_KEY = Buffer.from(SAVE_KEY_BYTES).toString('base64url');

describe('drawCode (#170 AC1)', () => {
  it('reads four random bytes as one number and keeps its last six digits', () => {
    expect(drawCode(drawing(117_901_063))).toBe('901063');
  });

  it('keeps leading zeros', () => {
    expect(drawCode(drawing(5))).toBe('000005');
  });

  it('accepts the largest number below the last whole million', () => {
    expect(drawCode(drawing(4_293_999_999))).toBe('999999');
  });

  it('draws again on a number at the last whole million, so every code is equally likely', () => {
    expect(drawCode(drawing(4_294_000_000, 42))).toBe('000042');
  });

  it('draws again on the largest number four bytes hold', () => {
    expect(drawCode(drawing(0xff_ff_ff_ff, 7))).toBe('000007');
  });

  it('draws six digits from the Web Crypto source by default', () => {
    expect(drawCode()).toMatch(/^\d{6}$/);
  });
});

describe('codeHash (#170 AC1)', () => {
  it('is the HMAC-SHA-256 of the code, labelled, under the secret', async () => {
    const expected = createHmac('sha256', SECRET)
      .update('pairing-code:123456')
      .digest();
    expect(Buffer.from(await codeHash('123456', SECRET))).toEqual(expected);
  });

  it('differs under another secret, so a stored hash cannot be tried without the key', async () => {
    const one = Buffer.from(await codeHash('123456', SECRET));
    const other = Buffer.from(await codeHash('123456', `${SECRET}-2`));
    expect(one.equals(other)).toBe(false);
  });

  it('refuses an empty secret, which would hash every code the way anyone could', async () => {
    await expect(codeHash('123456', '')).rejects.toThrow('RATE_KEY is not set');
  });
});

/** A code pairing made with ids, clock and randomness fixed, and what it saved. */
async function made(
  method: string,
  body: string | undefined,
  answers: ('saved' | 'clash')[] = ['saved'],
  random: RandomSource = drawing(123_456, 654_321, 111_111, 222_222),
) {
  const saved: { pairing: NewCodePairing; now: number }[] = [];
  const response = await createCodePairing(
    new Request('https://sync.test/v1/pairings/code', {
      method,
      ...(body === undefined ? {} : { body }),
    }),
    'player-a',
    (pairing, now) => {
      saved.push({ pairing, now });
      return Promise.resolve(answers[saved.length - 1] ?? 'saved');
    },
    { uuid: () => 'pairing-1', now: () => NOW, random, secret: SECRET },
  );
  return { response, saved };
}

const upload = JSON.stringify({ saveKey: SAVE_KEY });

describe('createCodePairing (#170 AC1, AC3, AC4)', () => {
  it('answers 201 with the code once and when it expires, never cached', async () => {
    const { response } = await made('POST', upload);
    expect({
      status: response.status,
      cache: response.headers.get('cache-control'),
      body: await response.json(),
    }).toEqual({
      status: 201,
      cache: 'no-store',
      body: { code: '123456', expiresAt: NOW + PAIRING_TTL_MS },
    });
  });

  it('saves the code only as its keyed hash, with the save key’s bytes, for the device’s player', async () => {
    const { saved } = await made('POST', upload);
    expect(saved).toEqual([
      {
        pairing: {
          id: 'pairing-1',
          playerId: 'player-a',
          secretHash: await codeHash('123456', SECRET),
          saveKey: SAVE_KEY_BYTES,
          expiresAt: NOW + PAIRING_TTL_MS,
          createdAt: NOW,
        },
        now: NOW,
      },
    ]);
  });

  it('draws a new code when a live code already has the hash, and answers with the second', async () => {
    const { response, saved } = await made('POST', upload, ['clash', 'saved']);
    expect([response.status, await response.json(), saved.length]).toEqual([
      201,
      { code: '654321', expiresAt: NOW + PAIRING_TTL_MS },
      2,
    ]);
  });

  it('stops after CODE_DRAWS clashes with 503 naming it', async () => {
    const { response, saved } = await made('POST', upload, [
      'clash',
      'clash',
      'clash',
      'saved',
    ]);
    expect([response.status, await response.json(), saved.length]).toEqual([
      503,
      { error: 'code_clash' },
      CODE_DRAWS,
    ]);
  });

  it('draws at most 3 codes', () => {
    expect(CODE_DRAWS).toBe(3);
  });

  it.each([
    ['no save key', '{}', 'saveKey'],
    [
      'a save key of 42 characters',
      JSON.stringify({ saveKey: SAVE_KEY.slice(1) }),
      'saveKey',
    ],
    [
      'a save key of 44 characters',
      JSON.stringify({ saveKey: `${SAVE_KEY}A` }),
      'saveKey',
    ],
    [
      'a save key with a character outside base64url',
      JSON.stringify({ saveKey: `${SAVE_KEY.slice(1)}+` }),
      'saveKey',
    ],
    [
      'a field it does not take',
      JSON.stringify({ saveKey: SAVE_KEY, code: '123456' }),
      'code',
    ],
  ])(
    'refuses %s with 422 naming the field, saving nothing',
    async (_case, body, field) => {
      const { response, saved } = await made('POST', body);
      expect([response.status, await response.json(), saved.length]).toEqual([
        422,
        { error: 'invalid_field', field },
        0,
      ]);
    },
  );

  it('refuses a body that is not JSON with 400, saving nothing', async () => {
    const { response, saved } = await made('POST', 'not json');
    expect([response.status, saved.length]).toEqual([400, 0]);
  });

  it('accepts a body of exactly CODE_MAX_BYTES', async () => {
    const body = upload.padEnd(CODE_MAX_BYTES, ' ');
    const { response } = await made('POST', body);
    expect([body.length, response.status]).toEqual([CODE_MAX_BYTES, 201]);
  });

  it('refuses one byte more with 413, saving nothing', async () => {
    const { response, saved } = await made(
      'POST',
      upload.padEnd(CODE_MAX_BYTES + 1, ' '),
    );
    expect([response.status, saved.length]).toEqual([413, 0]);
  });

  it('answers any other method with 405 naming POST, saving nothing', async () => {
    const { response, saved } = await made('GET', undefined);
    expect([
      response.status,
      response.headers.get('allow'),
      saved.length,
    ]).toEqual([405, 'POST', 0]);
  });
});

/** A claim with ids, clock and randomness fixed; `held` is what D1 gives back. */
async function claimed(
  method: string,
  body: string | undefined,
  held: ClaimedCodePairing | null,
  now = NOW,
) {
  const consumed: Uint8Array[] = [];
  const saved: ClaimedDevice[] = [];
  const response = await claimCodePairing(
    new Request('https://sync.test/v1/pairings/code/claim', {
      method,
      ...(body === undefined ? {} : { body }),
    }),
    (secretHash) => {
      consumed.push(secretHash);
      return Promise.resolve(held);
    },
    (device) => {
      saved.push(device);
      return Promise.resolve();
    },
    {
      uuid: () => 'device-2',
      now: () => now,
      random: filled(3),
      secret: SECRET,
    },
  );
  return { response, consumed, saved };
}

const live: ClaimedCodePairing = {
  playerId: 'player-a',
  saveKey: SAVE_KEY_BYTES,
  expiresAt: NOW + PAIRING_TTL_MS,
};
const claim = JSON.stringify({ code: '012345' });

describe('claimCodePairing (#170 AC1, AC2, AC3)', () => {
  it('answers 201 with a new device token and the save key, for the pairing’s player, never cached', async () => {
    const { response } = await claimed('POST', claim, live);
    expect({
      status: response.status,
      cache: response.headers.get('cache-control'),
      body: await response.json(),
    }).toEqual({
      status: 201,
      cache: 'no-store',
      body: {
        playerId: 'player-a',
        token: newToken(filled(3)),
        saveKey: SAVE_KEY,
      },
    });
  });

  it('consumes the pairing by the code’s keyed hash, and saves the new device only as its token’s hash', async () => {
    const { consumed, saved } = await claimed('POST', claim, live);
    expect({ consumed, saved }).toEqual({
      consumed: [await codeHash('012345', SECRET)],
      saved: [
        {
          deviceId: 'device-2',
          playerId: 'player-a',
          tokenHash: await hashToken(newToken(filled(3))),
          createdAt: NOW,
        },
      ],
    });
  });

  it('answers a code D1 does not hold (wrong, claimed or swept) with the one 401, saving nothing', async () => {
    const { response, saved } = await claimed('POST', claim, null);
    expect([response.status, await response.json(), saved.length]).toEqual([
      401,
      { error: 'unauthorised' },
      0,
    ]);
  });

  it('accepts a claim at 9:59, a second before the code expires', async () => {
    const { response } = await claimed(
      'POST',
      claim,
      live,
      NOW + PAIRING_TTL_MS - 1000,
    );
    expect(response.status).toBe(201);
  });

  it.each([
    ['10:00, the moment the code expires', 0],
    ['10:01', 1000],
  ])(
    'answers a claim at %s with the same 401, saving nothing',
    async (_case, after) => {
      const { response, saved } = await claimed(
        'POST',
        claim,
        live,
        NOW + PAIRING_TTL_MS + after,
      );
      expect([response.status, await response.json(), saved.length]).toEqual([
        401,
        { error: 'unauthorised' },
        0,
      ]);
    },
  );

  it.each([
    ['five digits', JSON.stringify({ code: '12345' }), 'code'],
    ['seven digits', JSON.stringify({ code: '1234567' }), 'code'],
    ['letters', JSON.stringify({ code: 'abcdef' }), 'code'],
    ['a number, not text', JSON.stringify({ code: 123_456 }), 'code'],
    ['no code', '{}', 'code'],
    [
      'a field it does not take',
      JSON.stringify({ code: '123456', saveKey: 'k' }),
      'saveKey',
    ],
  ])(
    'refuses %s with 422 naming the field, consuming nothing',
    async (_case, body, field) => {
      const { response, consumed } = await claimed('POST', body, live);
      expect([response.status, await response.json(), consumed.length]).toEqual(
        [422, { error: 'invalid_field', field }, 0],
      );
    },
  );

  it('accepts a body of exactly CODE_CLAIM_MAX_BYTES', async () => {
    const body = claim.padEnd(CODE_CLAIM_MAX_BYTES, ' ');
    const { response } = await claimed('POST', body, live);
    expect([body.length, response.status]).toEqual([CODE_CLAIM_MAX_BYTES, 201]);
  });

  it('refuses one byte more with 413, consuming nothing', async () => {
    const { response, consumed } = await claimed(
      'POST',
      claim.padEnd(CODE_CLAIM_MAX_BYTES + 1, ' '),
      live,
    );
    expect([response.status, consumed.length]).toEqual([413, 0]);
  });

  it('answers any other method with 405 naming POST, consuming nothing', async () => {
    const { response, consumed } = await claimed('GET', undefined, live);
    expect([
      response.status,
      response.headers.get('allow'),
      consumed.length,
    ]).toEqual([405, 'POST', 0]);
  });

  it('is limited to 5 claims every 10 minutes per network', () => {
    expect(CODE_CLAIM_LIMIT).toEqual({ requests: 5, perSeconds: 600 });
  });
});
