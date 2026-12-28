/**
 * Saves kept in D1 (#166; spec §6.7): `saves` holds each player's current
 * version per course, `save_versions` the bytes of the last five (its
 * save_versions_keep_five trigger drops the sixth). Each write is one batch,
 * which D1 runs as a transaction, so two writers on one version never both
 * win: the second finds the version moved on and changes nothing.
 */
import type { SaveStore, VersionInfo } from './saves';
import type { SyncEnv } from './routes';

const CURRENT = `SELECT s.version AS version, v.ciphertext AS ciphertext
  FROM saves s JOIN save_versions v ON v.save_id = s.id AND v.version = s.version
  WHERE s.player_id = ? AND s.course = ?`;

const VERSIONS = `SELECT v.version AS version, v.created_at AS createdAt,
    length(v.ciphertext) AS bytes
  FROM save_versions v JOIN saves s ON s.id = v.save_id
  WHERE s.player_id = ? AND s.course = ?
  ORDER BY v.version DESC`;

/** The first save, unless the player has one for the course already. */
const CREATE_SAVE = `INSERT INTO saves (id, player_id, course, version, updated_at)
  VALUES (?, ?, ?, 1, ?)
  ON CONFLICT (player_id, course) DO NOTHING`;

/** Version 1's bytes, only when the save just made is there. */
const CREATE_VERSION = `INSERT INTO save_versions (save_id, version, ciphertext, created_at)
  SELECT id, 1, ?, ? FROM saves WHERE id = ?`;

/** The next version's bytes, only while `base` is still the current version. */
const NEXT_VERSION = `INSERT INTO save_versions (save_id, version, ciphertext, created_at)
  SELECT id, version + 1, ?, ? FROM saves
  WHERE player_id = ? AND course = ? AND version = ?`;

const RAISE_VERSION = `UPDATE saves SET version = version + 1, updated_at = ?
  WHERE player_id = ? AND course = ? AND version = ?`;

/**
 * A two-statement batch's answers, as far as a write needs them: D1 gives one
 * result per statement, each with the rows it changed.
 */
type TwoAnswers = readonly [
  { readonly meta: { readonly changes: number } },
  { readonly meta: { readonly changes: number } },
];

export function d1Saves(db: SyncEnv['DB']): SaveStore {
  return {
    current: async (playerId, course) => {
      const row = (await db
        .prepare(CURRENT)
        .bind(playerId, course)
        .first()) as { version: number; ciphertext: ArrayBuffer } | null;
      return row === null
        ? null
        : { version: row.version, bytes: new Uint8Array(row.ciphertext) };
    },
    versions: async (playerId, course) =>
      (await db.prepare(VERSIONS).bind(playerId, course).all())
        .results as VersionInfo[],
    create: async (playerId, course, bytes, now) => {
      const saveId = crypto.randomUUID();
      const [, version] = (await db.batch([
        db.prepare(CREATE_SAVE).bind(saveId, playerId, course, now),
        db.prepare(CREATE_VERSION).bind(bytes, now, saveId),
      ])) as TwoAnswers;
      return version.meta.changes === 1;
    },
    update: async (playerId, course, base, bytes, now) => {
      const [, raised] = (await db.batch([
        db.prepare(NEXT_VERSION).bind(bytes, now, playerId, course, base),
        db.prepare(RAISE_VERSION).bind(now, playerId, course, base),
      ])) as TwoAnswers;
      return raised.meta.changes === 1;
    },
  };
}
