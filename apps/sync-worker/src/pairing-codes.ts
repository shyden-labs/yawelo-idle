/**
 * Pairing by 6-digit code (#170; spec §6.6, §15): a device with no camera
 * uploads its save key `K` bound to a short code, and a new device claims
 * both with the code. The server sees `K` for the code's 10 minutes
 * (operator accepted). Web APIs only, so the unit suite runs it in Node and
 * the Worker runs it in workerd.
 */
import { z } from 'zod';
import type { RandomSource } from './devices';
import type { Limit } from './limit';
import type { PairingDeps, SaveClaimedDevice } from './pairings';

/** How many digits a pairing code has. */
export const CODE_DIGITS = 6;

/** How many codes there are: 000000 to 999999. */
export const CODE_SPACE = 10 ** CODE_DIGITS;

/**
 * Claims by code, per network (AC2): 5 every 10 minutes. RFC 8628 §5.1
 * advises rate-limiting guesses at short user codes; the figure is ours.
 */
export const CODE_CLAIM_LIMIT: Limit = { requests: 5, perSeconds: 600 };

/** How many codes a new pairing may draw before it gives up on a clash. */
export const CODE_DRAWS = 3;

/** The largest upload body accepted: `{"saveKey":"<43 characters>"}` with room for spacing. */
export const CODE_MAX_BYTES = 128;

/** An upload's body: the save key `K`, 32 bytes as unpadded base64url. */
export const codeBody = z.strictObject({
  saveKey: z.string().regex(/^[\w-]{43}$/),
});

/** The largest claim body accepted: `{"code":"123456"}` with room for spacing. */
export const CODE_CLAIM_MAX_BYTES = 64;

/** A claim's body: the 6-digit code, and nothing else. */
export const codeClaimBody = z.strictObject({
  code: z.string().regex(/^\d{6}$/),
});

/** A uniformly drawn 6-digit code, leading zeros kept. */
export function drawCode(_random?: RandomSource): string {
  throw new Error('drawCode is not written yet (#170)');
}

/**
 * The keyed hash a code is stored and looked up by: HMAC-SHA-256 under
 * `secret` (the Worker's RATE_KEY), so the 10^6 codes cannot be tried
 * against a stored hash without the key.
 */
export function codeHash(_code: string, _secret: string): Promise<Uint8Array> {
  throw new Error('codeHash is not written yet (#170)');
}

/** The row one code pairing adds. */
export interface NewCodePairing {
  readonly id: string;
  readonly playerId: string;
  readonly secretHash: Uint8Array;
  readonly saveKey: Uint8Array;
  readonly expiresAt: number;
  readonly createdAt: number;
}

/**
 * Deletes every pairing whose time is up at `now` and stores the code
 * pairing (one D1 batch, AC4); `clash` when a live code already has its hash.
 */
export type SaveCodePairing = (
  pairing: NewCodePairing,
  now: number,
) => Promise<'saved' | 'clash'>;

/** A pairing's dependencies and the key codes are hashed under. */
export interface CodeDeps extends PairingDeps {
  readonly secret: string;
}

/**
 * POST /v1/pairings/code: a 6-digit code for the verified device's player,
 * holding its save key until claimed or expired.
 */
export function createCodePairing(
  _request: Request,
  _playerId: string,
  _save: SaveCodePairing,
  _deps: CodeDeps,
): Promise<Response> {
  throw new Error('createCodePairing is not written yet (#170)');
}

/** What a consumed code pairing held. */
export interface ClaimedCodePairing {
  readonly playerId: string;
  readonly saveKey: Uint8Array;
  readonly expiresAt: number;
}

/**
 * Deletes the code pairing whose code hashes to `secretHash`, in the one
 * statement that reads it, and returns what it held; null when there is none.
 */
export type ConsumeCodePairing = (
  secretHash: Uint8Array,
) => Promise<ClaimedCodePairing | null>;

/**
 * POST /v1/pairings/code/claim: the new device sends the code and gets its
 * own device token and the save key, for the same player.
 */
export function claimCodePairing(
  _request: Request,
  _consume: ConsumeCodePairing,
  _save: SaveClaimedDevice,
  _deps: CodeDeps,
): Promise<Response> {
  throw new Error('claimCodePairing is not written yet (#170)');
}
