/**
 * Pairing by 6-digit code (#170; spec §6.6, §15): a device with no camera
 * uploads its save key `K` bound to a short code, and a new device claims
 * both with the code. The server sees `K` for the code's 10 minutes
 * (operator accepted). Web APIs only, so the unit suite runs it in Node and
 * the Worker runs it in workerd.
 */
import { z } from 'zod';
import {
  base64url,
  fromBase64url,
  hashToken,
  json,
  newToken,
  type RandomSource,
} from './devices';
import type { Limit } from './limit';
import {
  PAIRING_TTL_MS,
  type PairingDeps,
  type SaveClaimedDevice,
} from './pairings';
import { readBody } from './validate';

/** How many digits a pairing code has. */
export const CODE_DIGITS = 6;

/** How many codes there are: 000000 to 999999. */
export const CODE_SPACE = 10 ** CODE_DIGITS;

/**
 * Claims by code, per network (AC2): 5 every 10 minutes. RFC 8628 §5.1
 * advises rate-limiting guesses at short user codes; the figure is ours.
 */
export const CODE_CLAIM_LIMIT: Limit = { requests: 5, perSeconds: 600 };

/**
 * Failed claims by code across every network (Shyden, 2026-12-27): 1,000
 * every 10 minutes. Past it every claim answers as an unknown code until the
 * window ends, so one window gives a guesser with many networks at most a
 * 0.1% chance per live code (RFC 8628 §5.1; the figure is ours).
 */
export const CODE_FAILURE_LIMIT: Limit = { requests: 1000, perSeconds: 600 };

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

/**
 * Four random bytes hold numbers below 2^32; only those below this, the last
 * whole multiple of CODE_SPACE, are kept, so every code is equally likely.
 */
const LAST_WHOLE_SPACE = Math.floor(2 ** 32 / CODE_SPACE) * CODE_SPACE;

const defaultRandom: RandomSource = (bytes) => {
  crypto.getRandomValues(bytes);
  return bytes;
};

/**
 * A uniformly drawn 6-digit code, leading zeros kept: four random bytes read
 * as one big-endian number, drawn again while it is at or above the last
 * whole multiple of 10^6 (rejection sampling).
 */
export function drawCode(random: RandomSource = defaultRandom): string {
  for (;;) {
    const bytes = random(new Uint8Array(4));
    const value = new DataView(bytes.buffer).getUint32(0);
    if (value < LAST_WHOLE_SPACE)
      return String(value % CODE_SPACE).padStart(CODE_DIGITS, '0');
  }
}

/**
 * The keyed hash a code is stored and looked up by: HMAC-SHA-256 under
 * `secret` (the Worker's RATE_KEY), so the 10^6 codes cannot be tried
 * against a stored hash without the key.
 */
export async function codeHash(
  code: string,
  secret: string,
): Promise<Uint8Array> {
  if (secret.length === 0) throw new Error('RATE_KEY is not set');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(`pairing-code:${code}`),
    ),
  );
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
export async function createCodePairing(
  request: Request,
  playerId: string,
  save: SaveCodePairing,
  deps: CodeDeps,
): Promise<Response> {
  if (request.method !== 'POST')
    return json({ error: 'method_not_allowed' }, 405, { allow: 'POST' });
  const body = await readBody(request, codeBody, CODE_MAX_BYTES);
  if (!body.ok) return body.response;
  const now = deps.now();
  const expiresAt = now + PAIRING_TTL_MS;
  const saveKey = fromBase64url(body.data.saveKey);
  // A clash is a live code with the same hash: draw a new code, a few times.
  for (let draw = 0; draw < CODE_DRAWS; draw += 1) {
    const code = drawCode(deps.random);
    const stored = await save(
      {
        id: deps.uuid(),
        playerId,
        secretHash: await codeHash(code, deps.secret),
        saveKey,
        expiresAt,
        createdAt: now,
      },
      now,
    );
    if (stored === 'saved') return json({ code, expiresAt }, 201);
  }
  return json({ error: 'code_clash' }, 503);
}

/**
 * The one answer to a wrong, claimed, expired or over-limit code: it says
 * nothing of which (#170 AC2).
 */
export const unknownCode = (): Response => json({ error: 'unauthorised' }, 401);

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
export async function claimCodePairing(
  request: Request,
  consume: ConsumeCodePairing,
  save: SaveClaimedDevice,
  deps: CodeDeps,
): Promise<Response> {
  if (request.method !== 'POST')
    return json({ error: 'method_not_allowed' }, 405, { allow: 'POST' });
  const body = await readBody(request, codeClaimBody, CODE_CLAIM_MAX_BYTES);
  if (!body.ok) return body.response;
  const pairing = await consume(await codeHash(body.data.code, deps.secret));
  const now = deps.now();
  // Wrong, claimed already or expired: one answer, which says nothing of why.
  if (pairing === null || now >= pairing.expiresAt) return unknownCode();
  const token = newToken(deps.random);
  await save({
    deviceId: deps.uuid(),
    playerId: pairing.playerId,
    tokenHash: await hashToken(token),
    createdAt: now,
  });
  return json(
    { playerId: pairing.playerId, token, saveKey: base64url(pairing.saveKey) },
    201,
  );
}
