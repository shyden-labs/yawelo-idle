import {
  createWebPlatform,
  type DesktopBridge,
  type DesktopEvent,
} from '@yawelo-idle/platform';
import { describe, expect, it } from 'vitest';
import { describePlatformContract } from '@yawelo-idle/platform/contract';
import { standIn } from '@yawelo-idle/platform/contract/web-host';
import { createElectronPlatform } from '@yawelo-idle/platform/electron';
import { createFileStorage } from '../src/file-storage.ts';
import { handleDesktopRequest } from '../src/ipc.ts';
import { createNotifier } from '../src/notifier.ts';
import { memoryFiles } from './memory-files.ts';

/**
 * #257 AC2: the Electron platform passes the same Platform contract as the
 * web one, with no copy of the suite. The game's side runs against the real
 * main process handler, its save files over an in-memory disk, each request
 * structured-cloned as Electron's IPC does.
 */

function desktop(files = memoryFiles()) {
  const listeners = new Set<(event: DesktopEvent) => void>();
  const services = {
    storage: createFileStorage('/data/Yawelo Idle/saves', files),
    notifier: createNotifier({
      now: () => 0,
      setTimer: () => ({}),
      clearTimer: () => {},
      show: () => {},
      supported: () => true,
    }),
    quitReady: () => {},
  };
  const bridge: DesktopBridge = {
    shell: 'electron',
    invoke: (request) =>
      handleDesktopRequest(structuredClone(request), services) as never,
    onEvent(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const emit = (event: DesktopEvent) => {
    for (const listener of listeners) listener(event);
  };
  return { bridge, emit };
}

describePlatformContract('the Electron platform', () => {
  const { bridge, emit } = desktop();
  const base = createWebPlatform(
    standIn({ share: () => Promise.resolve() }).host,
  );
  return {
    platform: createElectronPlatform(bridge, base),
    driver: {
      hide: () => {
        emit({ kind: 'visibility', visible: false });
      },
      show: () => {
        emit({ kind: 'visibility', visible: true });
      },
      pageHide: () => {
        emit({ kind: 'pageHide' });
      },
    },
  };
});

describe('the Electron platform keeps the game’s saves in the desktop’s files (#257 AC1)', () => {
  it('a save the game writes is read back by a fresh shell over the same folder', async () => {
    const files = memoryFiles();
    const base = () => createWebPlatform(standIn().host);
    await createElectronPlatform(desktop(files).bridge, base()).storage.set(
      'save',
      new Uint8Array([5, 6]),
    );
    expect(
      await createElectronPlatform(desktop(files).bridge, base()).storage.get(
        'save',
      ),
    ).toEqual(new Uint8Array([5, 6]));
  });
});
