import { describe, expect, it } from 'vitest';
import type {
  DesktopBridge,
  DesktopEvent,
  DesktopRequest,
} from '../src/desktop-bridge';
import { createElectronPlatform } from '../src/electron';
import type { Platform } from '../src/platform';

/**
 * packages/platform/src/electron.ts (#257): the game's Platform inside the
 * desktop shell. Storage and notifications go to the main process over the
 * bridge; lifecycle comes from the shell's events; the rest is the web's.
 * The contract suite runs it against the real main process handler in
 * apps/desktop/test/platform-contract.test.ts (AC2).
 */

/** A bridge whose answers the test holds back until it says so. */
function fakeBridge() {
  const sent: DesktopRequest[] = [];
  const listeners = new Set<(event: DesktopEvent) => void>();
  const held: {
    request: DesktopRequest;
    answer: () => void;
    refuse: (error: Error) => void;
  }[] = [];
  let holding = false;
  const bridge: DesktopBridge = {
    shell: 'electron',
    invoke(request) {
      sent.push(request);
      const reply = ((): unknown => {
        switch (request.channel) {
          case 'storage.get':
            return new Uint8Array([4]);
          case 'storage.keys':
            return ['a', 'b'];
          case 'notifications.schedule':
          case 'notifications.cancel':
            return { done: true };
          default:
            return undefined;
        }
      })();
      if (!holding || request.channel === 'lifecycle.quitReady')
        return Promise.resolve(reply) as never;
      return new Promise((resolve, reject) => {
        held.push({
          request,
          answer: () => {
            resolve(reply as never);
          },
          refuse: reject,
        });
      });
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const emit = (event: DesktopEvent) => {
    for (const listener of listeners) listener(event);
  };
  const hold = () => {
    holding = true;
  };
  const release = () => {
    for (const { answer } of held.splice(0)) answer();
  };
  const fail = () => {
    for (const { refuse } of held.splice(0)) refuse(new Error('disk full'));
  };
  const channels = () => sent.map((r) => r.channel);
  return { bridge, sent, emit, hold, release, fail, channels, listeners };
}

const marker = (name: string) => ({ name }) as never;

/** A base whose members the test can tell apart. */
const base = {
  storage: marker('base storage'),
  notifications: marker('base notifications'),
  achievements: marker('base achievements'),
  entitlements: marker('base entitlements'),
  share: marker('base share'),
  haptics: marker('base haptics'),
  lifecycle: marker('base lifecycle'),
  audio: marker('base audio'),
} satisfies Platform;

/** Lets every queued callback and timer run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('the Electron platform: storage (#257 AC1)', () => {
  it('reads a key from the main process', async () => {
    const { bridge, sent } = fakeBridge();
    const value = await createElectronPlatform(bridge, base).storage.get(
      'save',
    );
    expect(value).toEqual(new Uint8Array([4]));
    expect(sent).toEqual([{ channel: 'storage.get', key: 'save' }]);
  });

  it('writes a key through the main process', async () => {
    const { bridge, sent } = fakeBridge();
    const bytes = new Uint8Array([1, 2]);
    await createElectronPlatform(bridge, base).storage.set('save', bytes);
    expect(sent).toEqual([{ channel: 'storage.set', key: 'save', bytes }]);
  });

  it('deletes a key through the main process', async () => {
    const { bridge, sent } = fakeBridge();
    await createElectronPlatform(bridge, base).storage.delete('save');
    expect(sent).toEqual([{ channel: 'storage.delete', key: 'save' }]);
  });

  it('lists the keys the main process holds', async () => {
    const { bridge, sent } = fakeBridge();
    expect(await createElectronPlatform(bridge, base).storage.keys()).toEqual([
      'a',
      'b',
    ]);
    expect(sent).toEqual([{ channel: 'storage.keys' }]);
  });
});

describe('the Electron platform: notifications (#257)', () => {
  it('schedules through the main process', async () => {
    const { bridge, sent } = fakeBridge();
    const notification = { id: 'n', title: 't', body: 'b', atMs: 5 };
    expect(
      await createElectronPlatform(bridge, base).notifications.schedule(
        notification,
      ),
    ).toEqual({ done: true });
    expect(sent).toEqual([{ channel: 'notifications.schedule', notification }]);
  });

  it('cancels through the main process', async () => {
    const { bridge, sent } = fakeBridge();
    expect(
      await createElectronPlatform(bridge, base).notifications.cancel('n'),
    ).toEqual({ done: true });
    expect(sent).toEqual([{ channel: 'notifications.cancel', id: 'n' }]);
  });
});

describe('the Electron platform keeps the web’s other members (#257)', () => {
  it.each([
    'achievements',
    'entitlements',
    'share',
    'haptics',
    'audio',
  ] as const)('%s is the base platform’s', (member) => {
    expect(createElectronPlatform(fakeBridge().bridge, base)[member]).toBe(
      base[member],
    );
  });
});

describe('the Electron platform: lifecycle from the shell (#257)', () => {
  it('reports each change of visibility once, starting visible', () => {
    const { bridge, emit } = fakeBridge();
    const seen: boolean[] = [];
    createElectronPlatform(bridge, base).lifecycle.onVisibility((visible) =>
      seen.push(visible),
    );
    emit({ kind: 'visibility', visible: true });
    emit({ kind: 'visibility', visible: false });
    emit({ kind: 'visibility', visible: false });
    emit({ kind: 'visibility', visible: true });
    expect(seen).toEqual([false, true]);
  });

  it('stops reporting visibility to a listener that unsubscribed', () => {
    const { bridge, emit } = fakeBridge();
    const seen: boolean[] = [];
    const stop = createElectronPlatform(bridge, base).lifecycle.onVisibility(
      (visible) => seen.push(visible),
    );
    stop();
    emit({ kind: 'visibility', visible: false });
    expect(seen).toEqual([]);
  });

  it('passes the shell’s page-hide on to every listener', () => {
    const { bridge, emit } = fakeBridge();
    const lifecycle = createElectronPlatform(bridge, base).lifecycle;
    let calls = 0;
    lifecycle.onPageHide(() => (calls += 1));
    lifecycle.onPageHide(() => (calls += 10));
    emit({ kind: 'pageHide' });
    expect(calls).toBe(11);
  });

  it('stops passing page-hide to a listener that unsubscribed', () => {
    const { bridge, emit } = fakeBridge();
    let calls = 0;
    const stop = createElectronPlatform(bridge, base).lifecycle.onPageHide(
      () => (calls += 1),
    );
    stop();
    emit({ kind: 'pageHide' });
    expect(calls).toBe(0);
  });
});

describe('the Electron platform on quit (#257 AC3)', () => {
  it('runs the page-hide listeners, then tells the shell it may close', async () => {
    const { bridge, emit, channels } = fakeBridge();
    const order: string[] = [];
    createElectronPlatform(bridge, base).lifecycle.onPageHide(() =>
      order.push(`saved, sent so far: ${channels().join(',')}`),
    );
    emit({ kind: 'quit' });
    await settle();
    expect(order).toEqual(['saved, sent so far: ']);
    expect(channels()).toEqual(['lifecycle.quitReady']);
  });

  it('waits for every write in flight before telling the shell', async () => {
    const { bridge, emit, channels, hold, release } = fakeBridge();
    const platform = createElectronPlatform(bridge, base);
    hold();
    void platform.storage.set('save', new Uint8Array([1]));
    emit({ kind: 'quit' });
    await settle();
    expect(channels()).toEqual(['storage.set']);
    release();
    await settle();
    expect(channels()).toEqual(['storage.set', 'lifecycle.quitReady']);
  });

  it('waits for a write a page-hide listener starts after its own awaits', async () => {
    const { bridge, emit, channels, hold, release } = fakeBridge();
    const platform = createElectronPlatform(bridge, base);
    hold();
    platform.lifecycle.onPageHide(() => {
      void (async () => {
        await Promise.resolve();
        await Promise.resolve();
        await platform.storage.set('save', new Uint8Array([1]));
      })();
    });
    emit({ kind: 'quit' });
    await settle();
    expect(channels()).toEqual(['storage.set']);
    release();
    await settle();
    expect(channels()).toEqual(['storage.set', 'lifecycle.quitReady']);
  });

  it('waits for a delete in flight too', async () => {
    const { bridge, emit, channels, hold, release } = fakeBridge();
    const platform = createElectronPlatform(bridge, base);
    hold();
    void platform.storage.delete('save');
    emit({ kind: 'quit' });
    await settle();
    expect(channels()).toEqual(['storage.delete']);
    release();
    await settle();
    expect(channels()).toEqual(['storage.delete', 'lifecycle.quitReady']);
  });

  it('still tells the shell when a write fails', async () => {
    const { bridge, emit, channels } = fakeBridge();
    const failing: DesktopBridge = {
      ...bridge,
      invoke: (request) =>
        request.channel === 'storage.set'
          ? Promise.reject(new Error('disk full'))
          : bridge.invoke(request),
    };
    const platform = createElectronPlatform(failing, base);
    platform.storage.set('save', new Uint8Array([1])).catch(() => {});
    emit({ kind: 'quit' });
    await settle();
    expect(channels()).toEqual(['lifecycle.quitReady']);
  });

  it('still tells the shell when a write it waited on fails', async () => {
    const { bridge, emit, channels, hold, fail } = fakeBridge();
    const platform = createElectronPlatform(bridge, base);
    hold();
    platform.storage.set('save', new Uint8Array([1])).catch(() => {});
    emit({ kind: 'quit' });
    await settle();
    fail();
    await settle();
    expect(channels()).toEqual(['storage.set', 'lifecycle.quitReady']);
  });

  it('lets a failed write reject for the game to see', async () => {
    const { bridge } = fakeBridge();
    const failing: DesktopBridge = {
      ...bridge,
      invoke: () => Promise.reject(new Error('disk full')),
    };
    await expect(
      createElectronPlatform(failing, base).storage.set('k', new Uint8Array()),
    ).rejects.toThrow('disk full');
  });
});
