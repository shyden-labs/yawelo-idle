import { createRequire } from 'node:module';
import { afterEach, expect, it, vi } from 'vitest';

/**
 * apps/desktop/src/preload.cts (#256 AC2): the sandboxed preload gives the
 * game one name, `yaweloDesktop`, holding only which shell it runs in.
 * Electron is stood in: the preload takes it with CommonJS `require`, which
 * Vitest's module mocks do not reach, so the fake goes into Node's require
 * cache under electron's own path.
 */
const require = createRequire(import.meta.url);
const electronPath = require.resolve('electron');

afterEach(() => {
  Reflect.deleteProperty(require.cache, electronPath);
});

it('exposes only the shell name to the game, under yaweloDesktop', async () => {
  const exposeInMainWorld = vi.fn();
  require.cache[electronPath] = {
    id: electronPath,
    filename: electronPath,
    loaded: true,
    exports: { contextBridge: { exposeInMainWorld } },
  } as NodeJS.Module;
  await import('../src/preload.cts');
  expect(exposeInMainWorld.mock.calls).toEqual([
    ['yaweloDesktop', { shell: 'electron' }],
  ]);
});
