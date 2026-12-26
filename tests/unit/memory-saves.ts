import type {
  Course,
  SaveStore,
  VersionInfo,
} from '../../apps/sync-worker/src/saves';

interface StoredVersion {
  readonly version: number;
  readonly bytes: Uint8Array;
  readonly createdAt: number;
}

/** How many versions D1 keeps of each save (its save_versions_keep_five trigger). */
const KEPT = 5;

/**
 * Saves held in memory the way D1 holds them in the Worker (#166): one save
 * per player and course, each new version one above the last, five kept.
 * `stored` shows what is held, oldest first.
 */
export function memorySaves(): SaveStore & {
  stored(playerId: string, course: Course): readonly StoredVersion[];
} {
  const held = new Map<string, StoredVersion[]>();
  const keyOf = (playerId: string, course: Course) => `${course}:${playerId}`;
  const add = (key: string, version: StoredVersion) => {
    held.set(key, [...(held.get(key) ?? []), version].slice(-KEPT));
  };
  return {
    stored: (playerId, course) => held.get(keyOf(playerId, course)) ?? [],
    current: (playerId, course) => {
      const newest = held.get(keyOf(playerId, course))?.at(-1);
      return Promise.resolve(
        newest === undefined
          ? null
          : { version: newest.version, bytes: newest.bytes },
      );
    },
    versions: (playerId, course) => {
      const versions = held.get(keyOf(playerId, course)) ?? [];
      return Promise.resolve(
        versions
          .toReversed()
          .map(({ version, createdAt, bytes }): VersionInfo => ({
            version,
            createdAt,
            bytes: bytes.byteLength,
          })),
      );
    },
    create: (playerId, course, bytes, now) => {
      const key = keyOf(playerId, course);
      if (held.has(key)) return Promise.resolve(false);
      add(key, { version: 1, bytes, createdAt: now });
      return Promise.resolve(true);
    },
    update: (playerId, course, base, bytes, now) => {
      const key = keyOf(playerId, course);
      if (held.get(key)?.at(-1)?.version !== base)
        return Promise.resolve(false);
      add(key, { version: base + 1, bytes, createdAt: now });
      return Promise.resolve(true);
    },
  };
}
