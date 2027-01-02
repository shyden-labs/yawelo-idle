import { describe, expect, it, vi } from 'vitest';
import {
  handleDesktopRequest,
  registerDesktopIpc,
  type DesktopServices,
  type RequestReceiver,
} from '../src/ipc.ts';

/**
 * apps/desktop/src/ipc.ts (#257 AC4): the main process checks every request
 * from the game against its schema, refuses anything it does not know, and
 * answers only the game's own page.
 */

const NOTIFICATION = {
  id: 'journey',
  title: 'A Journey has returned',
  body: 'Collect it.',
  atMs: 1_000,
};

function services(): DesktopServices & {
  readonly stored: Map<string, Uint8Array>;
  readonly calls: string[];
} {
  const stored = new Map<string, Uint8Array>([['save', new Uint8Array([7])]]);
  const calls: string[] = [];
  return {
    stored,
    calls,
    storage: {
      get: (key) => Promise.resolve(stored.get(key)),
      set: (key, bytes) => {
        stored.set(key, bytes);
        return Promise.resolve();
      },
      delete: (key) => {
        stored.delete(key);
        return Promise.resolve();
      },
      keys: () => Promise.resolve([...stored.keys()].sort()),
    },
    notifier: {
      schedule: (notification) => {
        calls.push(`schedule ${JSON.stringify(notification)}`);
        return { done: true };
      },
      cancel: (id) => {
        calls.push(`cancel ${id}`);
        return { done: false, reason: 'nothing was scheduled' };
      },
    },
    quitReady: () => {
      calls.push('quitReady');
    },
  };
}

describe('the main process answers each request it knows (#257 AC4)', () => {
  it('storage.get reads the stored bytes', async () => {
    expect(
      await handleDesktopRequest(
        { channel: 'storage.get', key: 'save' },
        services(),
      ),
    ).toEqual(new Uint8Array([7]));
  });

  it('storage.set stores the bytes', async () => {
    const main = services();
    expect(
      await handleDesktopRequest(
        { channel: 'storage.set', key: 'b', bytes: new Uint8Array([1]) },
        main,
      ),
    ).toBeUndefined();
    expect(main.stored.get('b')).toEqual(new Uint8Array([1]));
  });

  it('storage.delete removes the key', async () => {
    const main = services();
    await handleDesktopRequest(
      { channel: 'storage.delete', key: 'save' },
      main,
    );
    expect(main.stored.has('save')).toBe(false);
  });

  it('storage.keys lists the keys', async () => {
    expect(
      await handleDesktopRequest({ channel: 'storage.keys' }, services()),
    ).toEqual(['save']);
  });

  it('notifications.schedule passes the notification on and returns what happened', async () => {
    const main = services();
    expect(
      await handleDesktopRequest(
        { channel: 'notifications.schedule', notification: NOTIFICATION },
        main,
      ),
    ).toEqual({ done: true });
    expect(main.calls).toEqual([`schedule ${JSON.stringify(NOTIFICATION)}`]);
  });

  it('notifications.cancel passes the id on and returns what happened', async () => {
    const main = services();
    expect(
      await handleDesktopRequest(
        { channel: 'notifications.cancel', id: 'journey' },
        main,
      ),
    ).toEqual({ done: false, reason: 'nothing was scheduled' });
    expect(main.calls).toEqual(['cancel journey']);
  });

  it('lifecycle.quitReady tells the shell it may close', async () => {
    const main = services();
    expect(
      await handleDesktopRequest({ channel: 'lifecycle.quitReady' }, main),
    ).toBeUndefined();
    expect(main.calls).toEqual(['quitReady']);
  });
});

describe('the main process refuses anything else, and does nothing for it (#257 AC4)', () => {
  it.each([
    [
      'an unknown channel',
      { channel: 'shell.openExternal', url: 'https://example.com' },
    ],
    ['no channel', { key: 'save' }],
    ['null', null],
    ['a bare string', 'storage.keys'],
    ['an extra field', { channel: 'storage.keys', path: '/etc' }],
    ['a key that is not a string', { channel: 'storage.get', key: 5 }],
    ['an empty key', { channel: 'storage.get', key: '' }],
    [
      'a key longer than 256 characters',
      { channel: 'storage.get', key: 'k'.repeat(257) },
    ],
    [
      'bytes that are not a Uint8Array',
      { channel: 'storage.set', key: 'save', bytes: [1, 2] },
    ],
    [
      'a notification time that is not finite',
      {
        channel: 'notifications.schedule',
        notification: { ...NOTIFICATION, atMs: Number.POSITIVE_INFINITY },
      },
    ],
    [
      'a notification with an extra field',
      {
        channel: 'notifications.schedule',
        notification: { ...NOTIFICATION, icon: '/etc/passwd' },
      },
    ],
    ['a cancel with no id', { channel: 'notifications.cancel' }],
  ])('refuses %s', async (_label, raw) => {
    const main = services();
    await expect(handleDesktopRequest(raw, main)).rejects.toThrow(/refused/);
    expect(main.calls).toEqual([]);
    expect([...main.stored.keys()]).toEqual(['save']);
  });

  it('names an unknown channel in the refusal, so the log says what was asked', async () => {
    await expect(
      handleDesktopRequest({ channel: 'shell.openExternal' }, services()),
    ).rejects.toThrow(
      'refused a request on an unknown channel: "shell.openExternal"',
    );
  });
});

describe('the shell listens on one channel and answers only its own page (#257 AC4)', () => {
  function registered(): {
    readonly listen: Parameters<RequestReceiver['handle']>[1];
    readonly channel: string;
  } {
    const handle = vi.fn<RequestReceiver['handle']>();
    registerDesktopIpc({ handle }, services());
    expect(handle).toHaveBeenCalledTimes(1);
    const [channel, listen] = handle.mock.calls[0] ?? [];
    if (channel === undefined || listen === undefined)
      throw new Error('no handler registered');
    return { channel, listen };
  }

  it('registers one handler, on yawelo:request', () => {
    expect(registered().channel).toBe('yawelo:request');
  });

  it('answers a request from app://yawelo', async () => {
    const { listen } = registered();
    expect(
      await listen(
        { senderFrame: { url: 'app://yawelo/play/game/' } },
        { channel: 'storage.keys' },
      ),
    ).toEqual(['save']);
  });

  it.each([
    ['another origin', { url: 'https://example.com/' }],
    ['a file URL', { url: 'file:///etc/passwd' }],
    ['a frame already gone', null],
  ])('refuses a request from %s', async (_label, senderFrame) => {
    const { listen } = registered();
    await expect(
      listen({ senderFrame }, { channel: 'storage.keys' }),
    ).rejects.toThrow(/refused a request from/);
  });
});
