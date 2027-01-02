import { describe, expect, it, vi } from 'vitest';
import { createFileStorage } from '../src/file-storage.ts';
import { memoryFiles } from './memory-files.ts';

/**
 * apps/desktop/src/file-storage.ts (#257 AC1, AC3): the desktop shell keeps
 * each save key in its own file in the app data folder, written whole
 * before it replaces the old one.
 */

const SAVES = '/data/Yawelo Idle/saves';

describe('the desktop save files (#257 AC1)', () => {
  it('reads back the stored bytes, and a relaunch over the same folder reads them too', async () => {
    const disk = memoryFiles();
    await createFileStorage(SAVES, disk).set('save', new Uint8Array([1, 2, 3]));
    expect(await createFileStorage(SAVES, disk).get('save')).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it('reads a key never stored as undefined, before the folder exists', async () => {
    expect(
      await createFileStorage(SAVES, memoryFiles()).get('save'),
    ).toBeUndefined();
  });

  it('lists no keys before anything is saved', async () => {
    expect(await createFileStorage(SAVES, memoryFiles()).keys()).toEqual([]);
  });

  it('lists every key sorted, and delete removes one', async () => {
    const storage = createFileStorage(SAVES, memoryFiles());
    for (const key of ['save', 'backup.2', 'backup.1'])
      await storage.set(key, new Uint8Array([9]));
    await storage.delete('backup.2');
    expect(await storage.keys()).toEqual(['backup.1', 'save']);
  });

  it('deletes a key never stored without complaint', async () => {
    const storage = createFileStorage(SAVES, memoryFiles());
    await expect(storage.delete('save')).resolves.toBeUndefined();
  });

  it('keeps a key naming other folders inside the saves folder, and reads it back by name', async () => {
    const disk = memoryFiles();
    const storage = createFileStorage(SAVES, disk);
    await storage.set('../../escape/é', new Uint8Array([4]));
    expect(
      [...disk.files.keys()].every((path) => path.startsWith(`${SAVES}/`)),
    ).toBe(true);
    expect(
      [...disk.files.keys()].some((path) =>
        path.slice(SAVES.length + 1).includes('/'),
      ),
    ).toBe(false);
    expect(await storage.keys()).toEqual(['../../escape/é']);
  });

  it('writes with the flush option, so the bytes reach the disk before the rename', async () => {
    const disk = memoryFiles();
    const writeFile = vi.spyOn(disk, 'writeFile');
    await createFileStorage(SAVES, disk).set('save', new Uint8Array([5]));
    expect(writeFile.mock.calls.map((call) => call[2])).toEqual([
      { flush: true },
    ]);
  });
});

describe('saves of one key land in the order they were asked for (#257 AC1)', () => {
  it('a slow first write never lands over a second one', async () => {
    const disk = memoryFiles();
    const write = disk.writeFile.bind(disk);
    let first = true;
    vi.spyOn(disk, 'writeFile').mockImplementation(
      async (path, bytes, options) => {
        if (first) {
          first = false;
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        await write(path, bytes, options);
      },
    );
    const storage = createFileStorage(SAVES, disk);
    await Promise.all([
      storage.set('save', new Uint8Array([1])),
      storage.set('save', new Uint8Array([2])),
    ]);
    expect(await storage.get('save')).toEqual(new Uint8Array([2]));
  });
});

describe('a save interrupted by a kill leaves the previous good save (#257 AC3)', () => {
  it('a kill part-way through a write keeps the old bytes, and the half-written file is not a key', async () => {
    const disk = memoryFiles();
    await createFileStorage(SAVES, disk).set('save', new Uint8Array([1]));
    disk.killDuringWrite();
    void createFileStorage(SAVES, disk).set(
      'save',
      new Uint8Array([2, 3, 4, 5]),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    const relaunched = createFileStorage(SAVES, disk);
    expect(await relaunched.get('save')).toEqual(new Uint8Array([1]));
    expect(await relaunched.keys()).toEqual(['save']);
  });
});
