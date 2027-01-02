import type { SaveFiles } from '../src/file-storage.ts';

/**
 * A disk stood in for the unit tests (#257): files and folders in a Map,
 * failing as node:fs/promises does (ENOENT) for what is not there.
 * `killDuringWrite` makes the next write leave only the first half of its
 * bytes and never finish, as a process killed part-way through would.
 */
export interface MemoryFiles extends SaveFiles {
  readonly files: Map<string, Uint8Array>;
  killDuringWrite(): void;
}

const missing = (path: string): Error =>
  Object.assign(new Error(`ENOENT: no such file or directory, '${path}'`), {
    code: 'ENOENT',
  });

export function memoryFiles(): MemoryFiles {
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>();
  let killed = false;
  const parent = (path: string): string => path.slice(0, path.lastIndexOf('/'));
  return {
    files,
    killDuringWrite() {
      killed = true;
    },
    readFile(path) {
      const bytes = files.get(path);
      return bytes === undefined
        ? Promise.reject(missing(path))
        : Promise.resolve(Uint8Array.from(bytes));
    },
    writeFile(path, bytes) {
      if (!folders.has(parent(path))) return Promise.reject(missing(path));
      if (killed) {
        files.set(path, bytes.slice(0, Math.floor(bytes.length / 2)));
        return new Promise<void>(() => undefined);
      }
      files.set(path, Uint8Array.from(bytes));
      return Promise.resolve();
    },
    rename(from, to) {
      const bytes = files.get(from);
      if (bytes === undefined) return Promise.reject(missing(from));
      files.delete(from);
      files.set(to, bytes);
      return Promise.resolve();
    },
    rm(path) {
      files.delete(path);
      return Promise.resolve();
    },
    readdir(path) {
      if (!folders.has(path)) return Promise.reject(missing(path));
      return Promise.resolve(
        [...files.keys()]
          .filter((file) => parent(file) === path)
          .map((file) => file.slice(path.length + 1)),
      );
    },
    mkdir(path) {
      folders.add(path);
      return Promise.resolve(undefined);
    },
  };
}
