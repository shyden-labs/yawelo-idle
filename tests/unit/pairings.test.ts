import { describe, expect, it } from 'vitest';
import {
  hashToken,
  newToken,
  type RandomSource,
} from '../../apps/sync-worker/src/devices';
import {
  CLAIM_MAX_BYTES,
  claimPairing,
  createPairing,
  PAIRING_MAX_BYTES,
  PAIRING_TTL_MS,
  type ClaimedDevice,
  type ClaimedPairing,
  type NewPairing,
} from '../../apps/sync-worker/src/pairings';

/**
 * Pairing by QR (#169; spec §6.6, D6): the pure part of making a pairing
 * token, run in Node. The route and its D1 rows are the sync Worker's
 * harness tests (apps/sync-worker/test/pairings.test.ts).
 */

/** A random source that fills every byte with `value`. */
const filled =
  (value: number): RandomSource =>
  (bytes) =>
    bytes.fill(value);

const NOW = 1_000_000;

/** A pairing made with ids, clock and randomness fixed, and what it saved. */
async function made(method: string, body?: string) {
  const saved: { pairing: NewPairing; now: number }[] = [];
  const response = await createPairing(
    new Request('https://sync.test/v1/pairings', {
      method,
      ...(body === undefined ? {} : { body }),
    }),
    'player-a',
    (pairing, now) => {
      saved.push({ pairing, now });
      return Promise.resolve();
    },
    { uuid: () => 'pairing-1', now: () => NOW, random: filled(7) },
  );
  return { response, saved };
}

describe('createPairing (#169 AC1, AC3)', () => {
  it('answers 201 with the token once and when it expires, never cached', async () => {
    const { response } = await made('POST', '{}');
    expect({
      status: response.status,
      cache: response.headers.get('cache-control'),
      body: await response.json(),
    }).toEqual({
      status: 201,
      cache: 'no-store',
      body: {
        pairingToken: newToken(filled(7)),
        expiresAt: NOW + PAIRING_TTL_MS,
      },
    });
  });

  it('expires 10 minutes after it is made', () => {
    expect(PAIRING_TTL_MS).toBe(600_000);
  });

  it('saves the token only as its hash, for the device’s player, at the clock’s time', async () => {
    const { saved } = await made('POST', '{}');
    expect(saved).toEqual([
      {
        pairing: {
          id: 'pairing-1',
          playerId: 'player-a',
          secretHash: await hashToken(newToken(filled(7))),
          expiresAt: NOW + PAIRING_TTL_MS,
          createdAt: NOW,
        },
        now: NOW,
      },
    ]);
  });

  it('refuses a save key in the body with 422 naming it, saving nothing', async () => {
    const { response, saved } = await made('POST', '{"saveKey":"AAAA"}');
    expect([response.status, await response.json(), saved.length]).toEqual([
      422,
      { error: 'invalid_field', field: 'saveKey' },
      0,
    ]);
  });

  it('refuses a body that is not JSON with 400, saving nothing', async () => {
    const { response, saved } = await made('POST', 'not json');
    expect([response.status, saved.length]).toEqual([400, 0]);
  });

  it('accepts a body of exactly PAIRING_MAX_BYTES', async () => {
    const body = `{${' '.repeat(PAIRING_MAX_BYTES - 2)}}`;
    const { response } = await made('POST', body);
    expect(response.status).toBe(201);
  });

  it('refuses one byte more with 413, saving nothing', async () => {
    const body = `{${' '.repeat(PAIRING_MAX_BYTES - 1)}}`;
    const { response, saved } = await made('POST', body);
    expect([response.status, saved.length]).toEqual([413, 0]);
  });

  it('answers any other method with 405 naming POST', async () => {
    const { response, saved } = await made('GET');
    expect([
      response.status,
      response.headers.get('allow'),
      saved.length,
    ]).toEqual([405, 'POST', 0]);
  });
});

/** A pairing token as the QR code carries it: 43 base64url characters. */
const PAIRING_TOKEN = newToken(filled(3));
const EXPIRES_AT = NOW + PAIRING_TTL_MS;

/**
 * A claim at `now`, against a D1 stand-in whose consume finds `held` (or
 * nothing), with what it was asked to consume and what it saved.
 */
async function claimed(
  method: string,
  body: string | undefined,
  { held, now = NOW }: { held: ClaimedPairing | null; now?: number },
) {
  const consumed: Uint8Array[] = [];
  const saved: ClaimedDevice[] = [];
  const response = await claimPairing(
    new Request('https://sync.test/v1/pairings/claim', {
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
    { uuid: () => 'device-2', now: () => now, random: filled(9) },
  );
  return { response, consumed, saved };
}

const CLAIM = JSON.stringify({ pairingToken: PAIRING_TOKEN });
const HELD: ClaimedPairing = { playerId: 'player-a', expiresAt: EXPIRES_AT };

describe('claimPairing (#169 AC2, AC4)', () => {
  it('answers 201 with a new device token for the pairing’s player, never cached', async () => {
    const { response } = await claimed('POST', CLAIM, { held: HELD });
    expect({
      status: response.status,
      cache: response.headers.get('cache-control'),
      body: await response.json(),
    }).toEqual({
      status: 201,
      cache: 'no-store',
      body: { playerId: 'player-a', token: newToken(filled(9)) },
    });
  });

  it('consumes the pairing by its token’s hash, and saves the new device only as its token’s hash', async () => {
    const { consumed, saved } = await claimed('POST', CLAIM, { held: HELD });
    expect({ consumed, saved }).toEqual({
      consumed: [await hashToken(PAIRING_TOKEN)],
      saved: [
        {
          deviceId: 'device-2',
          playerId: 'player-a',
          tokenHash: await hashToken(newToken(filled(9))),
          createdAt: NOW,
        },
      ],
    });
  });

  it('answers a token D1 does not hold (unknown, or claimed already) with the one 401, saving nothing', async () => {
    const { response, saved } = await claimed('POST', CLAIM, { held: null });
    expect({
      status: response.status,
      cache: response.headers.get('cache-control'),
      body: await response.json(),
      saved: saved.length,
    }).toEqual({
      status: 401,
      cache: 'no-store',
      body: { error: 'unauthorised' },
      saved: 0,
    });
  });

  it('accepts a claim in the last millisecond before the pairing expires', async () => {
    const { response } = await claimed('POST', CLAIM, {
      held: HELD,
      now: EXPIRES_AT - 1,
    });
    expect(response.status).toBe(201);
  });

  it('answers a claim at the moment the pairing expires with the same 401, saving nothing', async () => {
    const { response, saved } = await claimed('POST', CLAIM, {
      held: HELD,
      now: EXPIRES_AT,
    });
    expect([response.status, await response.json(), saved.length]).toEqual([
      401,
      { error: 'unauthorised' },
      0,
    ]);
  });

  it('refuses a token that is not 43 base64url characters with 422 naming it, consuming nothing', async () => {
    const { response, consumed } = await claimed(
      'POST',
      JSON.stringify({ pairingToken: PAIRING_TOKEN.slice(1) }),
      { held: HELD },
    );
    expect([response.status, await response.json(), consumed.length]).toEqual([
      422,
      { error: 'invalid_field', field: 'pairingToken' },
      0,
    ]);
  });

  it('refuses a save key sent with the claim with 422 naming it, consuming nothing', async () => {
    const { response, consumed } = await claimed(
      'POST',
      JSON.stringify({ pairingToken: PAIRING_TOKEN, saveKey: 'AAAA' }),
      { held: HELD },
    );
    expect([response.status, await response.json(), consumed.length]).toEqual([
      422,
      { error: 'invalid_field', field: 'saveKey' },
      0,
    ]);
  });

  it('accepts a body of exactly CLAIM_MAX_BYTES', async () => {
    const body = `${CLAIM.slice(0, -1)}${' '.repeat(CLAIM_MAX_BYTES - CLAIM.length)}}`;
    const { response } = await claimed('POST', body, { held: HELD });
    expect([body.length, response.status]).toEqual([CLAIM_MAX_BYTES, 201]);
  });

  it('refuses one byte more with 413, consuming nothing', async () => {
    const body = `${CLAIM.slice(0, -1)}${' '.repeat(CLAIM_MAX_BYTES - CLAIM.length + 1)}}`;
    const { response, consumed } = await claimed('POST', body, { held: HELD });
    expect([response.status, consumed.length]).toEqual([413, 0]);
  });

  it('answers any other method with 405 naming POST, consuming nothing', async () => {
    const { response, consumed } = await claimed('GET', undefined, {
      held: HELD,
    });
    expect([
      response.status,
      response.headers.get('allow'),
      consumed.length,
    ]).toEqual([405, 'POST', 0]);
  });
});
