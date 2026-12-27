import { describe, expect, it } from 'vitest';
import {
  hashToken,
  newToken,
  type RandomSource,
} from '../../apps/sync-worker/src/devices';
import {
  createPairing,
  PAIRING_MAX_BYTES,
  PAIRING_TTL_MS,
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
