/**
 * Pairing by QR (#169; spec §6.6, D6): a device asks for a one-time pairing
 * token, shows it in a QR code beside the save key `K`, and a new device
 * claims it. The Worker keeps only the token's SHA-256 and never receives
 * `K` for a QR pairing. Web APIs only, so the unit suite runs it in Node and
 * the Worker runs it in workerd.
 */
import { z } from 'zod';
import type { RandomSource } from './devices';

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
export function createPairing(
  _request: Request,
  _playerId: string,
  _save: SavePairing,
  _deps: PairingDeps,
): Promise<Response> {
  throw new Error('createPairing is not written yet (#169)');
}
