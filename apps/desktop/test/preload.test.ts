import { createRequire } from 'node:module';
import type { DesktopBridge, DesktopEvent } from '@yawelo-idle/platform';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/**
 * apps/desktop/src/preload.cts (#256 AC2, #257): the sandboxed preload gives
 * the game one name, `yaweloDesktop`, holding which shell it runs in and the
 * two ways to reach the main process: `invoke` on `yawelo:request` and
 * `onEvent` on `yawelo:event`. Nothing else of Electron or Node reaches the
 * game. Electron is stood in: the preload takes it with CommonJS `require`,
 * which Vitest's module mocks do not reach, so the fake goes into Node's
 * require cache under electron's own path.
 */
const require = createRequire(import.meta.url);
const electronPath = require.resolve('electron');

type IpcListener = (event: unknown, payload: unknown) => void;

const fake = {
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
};

beforeEach(() => {
  vi.resetModules();
  for (const mock of Object.values(fake)) mock.mockReset();
  require.cache[electronPath] = {
    id: electronPath,
    filename: electronPath,
    loaded: true,
    exports: {
      contextBridge: { exposeInMainWorld: fake.exposeInMainWorld },
      ipcRenderer: {
        invoke: fake.invoke,
        on: fake.on,
        removeListener: fake.removeListener,
      },
    },
  } as NodeJS.Module;
});

afterEach(() => {
  Reflect.deleteProperty(require.cache, electronPath);
});

/** Runs the preload and returns what it gave the game. */
async function exposed(): Promise<DesktopBridge> {
  await import('../src/preload.cts');
  expect(fake.exposeInMainWorld).toHaveBeenCalledTimes(1);
  const [key, bridge] = fake.exposeInMainWorld.mock.calls[0] as [
    string,
    DesktopBridge,
  ];
  expect(key).toBe('yaweloDesktop');
  return bridge;
}

it('exposes one name, yaweloDesktop, holding only shell, invoke and onEvent', async () => {
  const bridge = await exposed();
  expect(Object.keys(bridge)).toEqual(['shell', 'invoke', 'onEvent']);
  expect(bridge.shell).toBe('electron');
});

it('invoke sends the request on yawelo:request and gives back the answer', async () => {
  const bridge = await exposed();
  fake.invoke.mockResolvedValue(['start-choice']);
  const request = { channel: 'storage.keys' } as const;
  await expect(bridge.invoke(request)).resolves.toEqual(['start-choice']);
  expect(fake.invoke.mock.calls).toEqual([['yawelo:request', request]]);
});

it('onEvent listens on yawelo:event and hands over the event alone', async () => {
  const bridge = await exposed();
  const heard: DesktopEvent[] = [];
  bridge.onEvent((event) => heard.push(event));
  expect(fake.on).toHaveBeenCalledTimes(1);
  const [channel, listener] = fake.on.mock.calls[0] as [string, IpcListener];
  expect(channel).toBe('yawelo:event');
  listener({ sender: 'the IPC event' }, { kind: 'visibility', visible: false });
  listener({ sender: 'the IPC event' }, { kind: 'pageHide' });
  expect(heard).toEqual([
    { kind: 'visibility', visible: false },
    { kind: 'pageHide' },
  ]);
});

it('the unsubscribe removes that listener from yawelo:event', async () => {
  const bridge = await exposed();
  const unsubscribe = bridge.onEvent(() => undefined);
  const [, listener] = fake.on.mock.calls[0] as [string, IpcListener];
  expect(fake.removeListener).not.toHaveBeenCalled();
  unsubscribe();
  expect(fake.removeListener.mock.calls).toEqual([['yawelo:event', listener]]);
});
