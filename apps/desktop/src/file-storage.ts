import type { PlatformStorage } from '@yawelo-idle/platform';

/**
 * The part of `node:fs/promises` the save files use, passed in so the unit
 * tests stand the disk in (#257). main.ts passes the real module.
 */
export interface SaveFiles {
  readFile(path: string): Promise<Uint8Array>;
  writeFile(
    path: string,
    bytes: Uint8Array,
    options: { readonly flush: true },
  ): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  rm(path: string, options: { readonly force: true }): Promise<void>;
  readdir(path: string): Promise<string[]>;
  mkdir(path: string, options: { readonly recursive: true }): Promise<unknown>;
}

const SUFFIX = '.bin';
const PARTIAL = '.tmp';

/** A key as a file name: base64url, so no key can name another folder. */
const fileName = (key: string): string =>
  Buffer.from(key, 'utf8').toString('base64url') + SUFFIX;

const keyOf = (name: string): string =>
  Buffer.from(name.slice(0, -SUFFIX.length), 'base64url').toString('utf8');

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * The desktop shell's saves (#257 AC1): one file per key in `directory`, the
 * app data folder's `saves`. A write goes to a partial file, flushed to the
 * disk, then renamed over the old one, so a kill part-way leaves the previous
 * good save (AC3). Writes of one key queue behind each other.
 */
export function createFileStorage(
  directory: string,
  files: SaveFiles,
): PlatformStorage {
  const path = (key: string): string => `${directory}/${fileName(key)}`;
  const queues = new Map<string, Promise<void>>();
  const queued = (key: string, act: () => Promise<void>): Promise<void> => {
    const next = (queues.get(key) ?? Promise.resolve()).then(act);
    queues.set(
      key,
      next.catch(() => undefined),
    );
    return next;
  };
  return {
    async get(key) {
      try {
        return Uint8Array.from(await files.readFile(path(key)));
      } catch (error) {
        if (isMissing(error)) return undefined;
        throw error;
      }
    },
    set(key, bytes) {
      const copy = Uint8Array.from(bytes);
      return queued(key, async () => {
        await files.mkdir(directory, { recursive: true });
        const partial = path(key) + PARTIAL;
        await files.writeFile(partial, copy, { flush: true });
        await files.rename(partial, path(key));
      });
    },
    delete(key) {
      return queued(key, () => files.rm(path(key), { force: true }));
    },
    async keys() {
      let names: string[];
      try {
        names = await files.readdir(directory);
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
      return names
        .filter((name) => name.endsWith(SUFFIX))
        .map(keyOf)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    },
  };
}
