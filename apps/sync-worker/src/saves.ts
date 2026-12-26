/**
 * The cloud save (#166; spec §6.6, §6.7). A device uploads its save sealed
 * under the player's key K (AES-256-GCM; K never reaches the server) and
 * fetches the current one. The Worker keeps the bytes exactly as they come
 * and never opens or inspects them (AC5). A save's version only rises, one
 * at a time, and D1 keeps its last five (the save_versions_keep_five
 * trigger).
 */
import { z } from 'zod';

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

/** `PUT /v1/saves`: a new version, under `If-None-Match: *` or `If-Match`. */
export function putSave(
  _request: Request,
  _playerId: string,
  _course: Course,
  _store: SaveStore,
  _now: number,
): Promise<Response> {
  return Promise.reject(new Error('putSave is not built yet (#166)'));
}

/** `GET /v1/saves`: the current version's bytes, its version as the ETag. */
export function getSave(
  _playerId: string,
  _course: Course,
  _store: SaveStore,
): Promise<Response> {
  return Promise.reject(new Error('getSave is not built yet (#166)'));
}

/** `GET /v1/saves/versions`: the kept versions, without their bytes. */
export function listVersions(
  _playerId: string,
  _course: Course,
  _store: SaveStore,
): Promise<Response> {
  return Promise.reject(new Error('listVersions is not built yet (#166)'));
}
