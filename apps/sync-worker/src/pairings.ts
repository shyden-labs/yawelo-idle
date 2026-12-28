/**
 * Pairing by QR (#169; spec §6.6, D6): a device asks for a one-time pairing
 * token, shows it in a QR code beside the save key `K`, and a new device
 * claims it. The Worker keeps only the token's SHA-256 and never receives
 * `K` for a QR pairing. Web APIs only, so the unit suite runs it in Node and
 * the Worker runs it in workerd.
 */
import { z } from 'zod';
import { hashToken, json, newToken, type RandomSource } from './devices';
import { readBody } from './validate';

/**
 * How long a pairing token can be claimed: 10 minutes, the same window
 * spec §6.6 gives a 6-digit pairing code.
 */
export const PAIRING_TTL_MS = 10 * 60 * 1000;

/** The largest body accepted: the body is `{}`, as a registration's is. */
export const PAIRING_MAX_BYTES = 64;

/** A pairing request's body: nothing, strictly, so `K` cannot be sent. */
export const pairingBody = z.strictObject({});

/** The row one QR pairing adds. */
export interface NewPairing {
  readonly id: string;
  readonly playerId: string;
  readonly secretHash: Uint8Array;
  readonly expiresAt: number;
  readonly createdAt: number;
}

/**
 * Stores a pairing and deletes every pairing whose time is up at `now`
 * (one D1 batch).
 */
export type SavePairing = (pairing: NewPairing, now: number) => Promise<void>;

/** Ids, the clock and randomness, so tests can stand them in. */
export interface PairingDeps {
  readonly uuid: () => string;
  readonly now: () => number;
  readonly random?: RandomSource;
}

/**
 * POST /v1/pairings: a one-time pairing token for the verified device's
 * player, returned once with when it expires.
 */
export async function createPairing(
  request: Request,
  playerId: string,
  save: SavePairing,
  deps: PairingDeps,
): Promise<Response> {
  if (request.method !== 'POST')
    return json({ error: 'method_not_allowed' }, 405, { allow: 'POST' });
  const body = await readBody(request, pairingBody, PAIRING_MAX_BYTES);
  if (!body.ok) return body.response;
  const now = deps.now();
  const pairingToken = newToken(deps.random);
  const expiresAt = now + PAIRING_TTL_MS;
  await save(
    {
      id: deps.uuid(),
      playerId,
      secretHash: await hashToken(pairingToken),
      expiresAt,
      createdAt: now,
    },
    now,
  );
  return json({ pairingToken, expiresAt }, 201);
}

/** The largest claim body accepted: `{"pairingToken":"<43 characters>"}` with room for spacing. */
export const CLAIM_MAX_BYTES = 128;

/** A claim's body: the pairing token from the QR code, and nothing else. */
export const claimBody = z.strictObject({
  pairingToken: z.string().regex(/^[\w-]{43}$/),
});

/** What a consumed pairing held: whose it was, and when its time was up. */
export interface ClaimedPairing {
  readonly playerId: string;
  readonly expiresAt: number;
}

/**
 * Deletes the QR pairing whose token hashes to `secretHash`, in the one
 * statement that reads it, and returns what it held; null when there is none.
 */
export type ConsumePairing = (
  secretHash: Uint8Array,
) => Promise<ClaimedPairing | null>;

/** The row a claim adds: a new device for the pairing's player. */
export interface ClaimedDevice {
  readonly deviceId: string;
  readonly playerId: string;
  readonly tokenHash: Uint8Array;
  readonly createdAt: number;
}

/** Stores a claimed pairing's new device (one D1 insert). */
export type SaveClaimedDevice = (device: ClaimedDevice) => Promise<void>;

/**
 * POST /v1/pairings/claim: the new device sends the pairing token from the QR
 * code and gets its own device token for the same player.
 */
export async function claimPairing(
  request: Request,
  consume: ConsumePairing,
  save: SaveClaimedDevice,
  deps: PairingDeps,
): Promise<Response> {
  if (request.method !== 'POST')
    return json({ error: 'method_not_allowed' }, 405, { allow: 'POST' });
  const body = await readBody(request, claimBody, CLAIM_MAX_BYTES);
  if (!body.ok) return body.response;
  const pairing = await consume(await hashToken(body.data.pairingToken));
  const now = deps.now();
  // Unknown, claimed already or expired: one answer, which says nothing of why.
  if (pairing === null || now >= pairing.expiresAt)
    return json({ error: 'unauthorised' }, 401);
  const token = newToken(deps.random);
  await save({
    deviceId: deps.uuid(),
    playerId: pairing.playerId,
    tokenHash: await hashToken(token),
    createdAt: now,
  });
  return json({ playerId: pairing.playerId, token }, 201);
}
