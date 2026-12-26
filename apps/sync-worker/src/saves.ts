/**
 * The cloud save (#166; spec §6.6, §6.7). A device uploads its save sealed
 * under the player's key K (AES-256-GCM; K never reaches the server) and
 * fetches the current one. The Worker keeps the bytes exactly as they come
 * and never opens or inspects them (AC5). A save's version only rises, one
 * at a time, and D1 keeps its last five (the save_versions_keep_five
 * trigger).
 */
import { z } from 'zod';
import { readBytes } from './validate';

/**
 * The largest save accepted, in bytes: 256 KiB. A 5-week save's blob
 * measures 12,176 bytes and its state 74,030 before compression
 * (packages/save/test/blob-cost.test.ts, #159), so this is about 21 times
 * the one and over 3 times the other, and far under D1's 2,000,000-byte
 * limit on a row.
 */
export const SAVE_MAX_BYTES = 262_144;

/** The query every save route takes: which course's save. */
export const saveQuery = z.strictObject({
  course: z.enum(['en-id', 'id-en']),
});

export type Course = z.infer<typeof saveQuery>['course'];

/** One kept version as the list shows it: never its bytes. */
export interface VersionInfo {
  readonly version: number;
  /** When it was stored, in Unix milliseconds. */
  readonly createdAt: number;
  /** Its size in bytes. */
  readonly bytes: number;
}

/** Where saves are kept: D1 in the Worker, memory in a unit test. */
export interface SaveStore {
  /** The current version and its bytes, or null when there is no save. */
  current(
    playerId: string,
    course: Course,
  ): Promise<{ readonly version: number; readonly bytes: Uint8Array } | null>;
  /** The kept versions, newest first. */
  versions(playerId: string, course: Course): Promise<VersionInfo[]>;
  /** Stores version 1, or answers false when the player has a save already. */
  create(
    playerId: string,
    course: Course,
    bytes: Uint8Array,
    now: number,
  ): Promise<boolean>;
  /** Stores version `base + 1`, or answers false unless `base` is current. */
  update(
    playerId: string,
    course: Course,
    base: number,
    bytes: Uint8Array,
    now: number,
  ): Promise<boolean>;
}

const answer = (
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', ...headers },
  });

/** A version as an ETag: the number in quotes, a strong tag (RFC 9110 8.8.3). */
const tagOf = (version: number) => `"${String(version)}"`;

/** One version as an If-Match names it: a whole number from 1, no leading zero. */
const VERSION_TAG = /^"([1-9]\d*)"$/;

/** What a write asks for: the first version, or the one after `base`. */
type Precondition =
  | { readonly ok: true; readonly base: number | null }
  | { readonly ok: false; readonly response: Response };

const invalid = (field: string): Precondition => ({
  ok: false,
  response: answer({ error: 'invalid_field', field }, 422),
});

/**
 * A write's precondition: `If-None-Match: *` for the first version, or
 * `If-Match` naming exactly the current one (one strong tag, a version
 * JavaScript counts exactly). A write naming neither is refused with 428
 * (RFC 6585 §3), so no device overwrites a save it has not seen.
 */
function preconditionOf(headers: Headers): Precondition {
  const ifMatch = headers.get('if-match');
  const ifNoneMatch = headers.get('if-none-match');
  if (ifMatch !== null) {
    const base = Number(VERSION_TAG.exec(ifMatch)?.[1]);
    return ifNoneMatch === null && Number.isSafeInteger(base)
      ? { ok: true, base }
      : invalid('if-match');
  }
  if (ifNoneMatch === null)
    return {
      ok: false,
      response: answer({ error: 'precondition_required' }, 428),
    };
  return ifNoneMatch === '*'
    ? { ok: true, base: null }
    : invalid('if-none-match');
}

/**
 * `PUT /v1/saves`: stores the request's bytes as the next version. A write
 * that loses (a version moved on, or a first save already made) is answered
 * 409 with the current version and stores nothing (AC3).
 */
export async function putSave(
  request: Request,
  playerId: string,
  course: Course,
  store: SaveStore,
  now: number,
): Promise<Response> {
  const precondition = preconditionOf(request.headers);
  if (!precondition.ok) return precondition.response;
  const body = await readBytes(request, SAVE_MAX_BYTES);
  if (!body.ok) return body.response;
  if (body.data.byteLength === 0) return answer({ error: 'invalid_body' }, 400);
  const { base } = precondition;
  const stored =
    base === null
      ? await store.create(playerId, course, body.data, now)
      : await store.update(playerId, course, base, body.data, now);
  if (!stored) {
    const current = await store.current(playerId, course);
    return answer(
      { error: 'version_conflict', version: current?.version ?? null },
      409,
    );
  }
  const version = (base ?? 0) + 1;
  return answer({ version }, base === null ? 201 : 200, {
    etag: tagOf(version),
  });
}

/** `GET /v1/saves`: the current version's bytes as stored, its version as the ETag. */
export async function getSave(
  playerId: string,
  course: Course,
  store: SaveStore,
): Promise<Response> {
  const current = await store.current(playerId, course);
  if (current === null) return answer({ error: 'not_found' }, 404);
  return new Response(current.bytes, {
    status: 200,
    headers: {
      'content-type': 'application/octet-stream',
      'cache-control': 'no-store',
      etag: tagOf(current.version),
    },
  });
}

/** `GET /v1/saves/versions`: the kept versions, newest first, without their bytes. */
export async function listVersions(
  playerId: string,
  course: Course,
  store: SaveStore,
): Promise<Response> {
  return answer({ versions: await store.versions(playerId, course) }, 200);
}
