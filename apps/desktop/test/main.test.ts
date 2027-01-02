import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CONTENT_SECURITY_POLICY, ORIGIN, START_URL } from '../src/origin.ts';

/**
 * The shell's main process (#256), run in-process with Electron mocked: each
 * handler it gives Electron is taken back and called here. The desktop suite
 * (tests/desktop/shell.spec.ts) proves the same shell in a real Electron.
 */

type Handler = (...args: never[]) => unknown;

const electron = vi.hoisted(() => {
  const appListeners = new Map<string, Handler>();
  const onceListeners = new Map<string, Handler>();
  const ipcHandlers = new Map<string, Handler>();
  const notifications: { options: unknown; show: ReturnType<typeof vi.fn> }[] =
    [];
  const windows: FakeWindow[] = [];
  class FakeWindow {
    loadURL = vi.fn(() => Promise.resolve());
    readonly listeners = new Map<string, Handler>();
    on = vi.fn((name: string, handler: Handler) => {
      this.listeners.set(name, handler);
    });
    webContents = { send: vi.fn() };
    options: unknown;
    constructor(options: unknown) {
      this.options = options;
      windows.push(this);
    }
  }
  class FakeNotification {
    static isSupported = vi.fn(() => true);
    show = vi.fn();
    options: unknown;
    constructor(options: unknown) {
      this.options = options;
      notifications.push(this);
    }
  }
  return {
    appListeners,
    onceListeners,
    ipcHandlers,
    notifications,
    windows,
    module: {
      app: {
        on: vi.fn((name: string, handler: Handler) => {
          appListeners.set(name, handler);
        }),
        once: vi.fn((name: string, handler: Handler) => {
          onceListeners.set(name, handler);
        }),
        isReady: vi.fn(() => false),
        quit: vi.fn(),
        getPath: vi.fn((name: string) => `/${name}`),
      },
      BrowserWindow: FakeWindow,
      Notification: FakeNotification,
      ipcMain: {
        handle: vi.fn((channel: string, handler: Handler) => {
          ipcHandlers.set(channel, handler);
        }),
      },
      net: { fetch: vi.fn() },
      protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
      session: {
        defaultSession: {
          setPermissionRequestHandler: vi.fn(),
          setPermissionCheckHandler: vi.fn(),
        },
      },
    },
  };
});

vi.mock('electron', () => electron.module);

/** The save folder's disk, stood in by memory (no file is written). */
const disk = vi.hoisted(() => ({ files: new Map<string, Uint8Array>() }));
vi.mock('node:fs/promises', async () => {
  const { memoryFiles } = await import('./memory-files.ts');
  const files = memoryFiles();
  disk.files = files.files;
  return { ...files, default: files };
});

const { app, net, protocol, session } = electron.module;
const GAME_ROOT = join(
  dirname(fileURLToPath(new URL('../src/main.ts', import.meta.url))),
  'game',
);

type Mock = ReturnType<typeof vi.fn>;

/** How many times main.ts served app:// or opened a window before ready. */
let beforeReady = -1;

/**
 * What main.ts asked of Electron as it loaded, and once Electron was ready. Kept here because Vitest clears
 * every mock's calls before each test (its default, clearMocks: true).
 */
const atLoad = new Map<Mock, { calls: unknown[][]; order: number[] }>();

beforeAll(async () => {
  await import('../src/main.ts');
  beforeReady = protocol.handle.mock.calls.length + electron.windows.length;
  electron.onceListeners.get('ready')?.();
  for (const mock of [
    protocol.registerSchemesAsPrivileged,
    protocol.handle,
    app.once,
    session.defaultSession.setPermissionRequestHandler,
    session.defaultSession.setPermissionCheckHandler,
    app.getPath,
    ...electron.windows.map((window) => window.loadURL),
  ])
    atLoad.set(mock, {
      calls: [...mock.mock.calls],
      order: [...mock.mock.invocationCallOrder],
    });
});

/** The calls main.ts made to one mock as it loaded. */
function loaded(mock: Mock | undefined): {
  calls: unknown[][];
  order: number[];
} {
  const record = mock === undefined ? undefined : atLoad.get(mock);
  if (record === undefined) throw new Error('not called as main.ts loaded');
  return record;
}

/** The handler main.ts gave one Electron call, by its argument position. */
function handed(mock: Mock, position = 0): Handler {
  const [call] = atLoad.get(mock)?.calls ?? mock.mock.calls;
  if (call === undefined) throw new Error('never called');
  return call[position] as Handler;
}

/** A fake web contents whose listeners main.ts sets are kept by name. */
function webContents() {
  const listeners = new Map<string, Handler>();
  const contents = {
    on: vi.fn((name: string, handler: Handler) => {
      listeners.set(name, handler);
    }),
    setWindowOpenHandler: vi.fn(),
  };
  const created = electron.appListeners.get('web-contents-created');
  if (created === undefined) throw new Error('no web-contents-created');
  created({} as never, contents as never);
  return { contents, listeners };
}

/** Calls one will-* listener with url, and says whether it was prevented. */
function prevented(listener: Handler | undefined, url: string): boolean {
  if (listener === undefined) throw new Error('no listener');
  const event = { preventDefault: vi.fn() };
  listener(event as never, url as never);
  return event.preventDefault.mock.calls.length > 0;
}

describe('the shell registers app:// before the app is ready (#256 AC1)', () => {
  it('as a standard, secure scheme the Fetch API supports', () => {
    expect(loaded(protocol.registerSchemesAsPrivileged).calls).toEqual([
      [
        [
          {
            scheme: 'app',
            privileges: { standard: true, secure: true, supportFetchAPI: true },
          },
        ],
      ],
    ]);
  });

  it('before it waits for ready', () => {
    const [registered] = loaded(protocol.registerSchemesAsPrivileged).order;
    const [waited] = loaded(app.once).order;
    expect(loaded(app.once).calls).toEqual([['ready', expect.any(Function)]]);
    expect(registered).toBeLessThan(waited ?? 0);
  });

  it('and serves nothing and opens no window until then', () => {
    expect(beforeReady).toBe(0);
  });

  it('and serves it once ready', () => {
    expect(loaded(protocol.handle).calls).toEqual([
      ['app', expect.any(Function)],
    ]);
  });
});

describe('the one window (#256 AC1, AC3)', () => {
  it('opens the game at the start URL', () => {
    expect(electron.windows).toHaveLength(1);
    expect(loaded(electron.windows[0]?.loadURL).calls).toEqual([[START_URL]]);
  });

  it('with the sandboxed preload and every security preference', () => {
    expect(electron.windows[0]?.options).toEqual({
      width: 1280,
      height: 800,
      webPreferences: {
        preload: join(dirname(GAME_ROOT), 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
        webviewTag: false,
      },
    });
  });
});

describe('no permission is granted (#256 AC3)', () => {
  it('refuses every permission request', () => {
    const answer = vi.fn();
    handed(session.defaultSession.setPermissionRequestHandler)(
      {} as never,
      'notifications' as never,
      answer as never,
    );
    expect(answer).toHaveBeenCalledWith(false);
  });

  it('answers every permission check no', () => {
    expect(handed(session.defaultSession.setPermissionCheckHandler)()).toBe(
      false,
    );
  });
});

describe('every web contents stays on app://yawelo (#256 AC3)', () => {
  it.each(['will-navigate', 'will-redirect'])(
    '%s off the origin is prevented',
    (name) => {
      expect(
        prevented(webContents().listeners.get(name), 'https://example.com/'),
      ).toBe(true);
    },
  );

  it.each(['will-navigate', 'will-redirect'])(
    '%s within the origin goes ahead',
    (name) => {
      expect(
        prevented(webContents().listeners.get(name), `${START_URL}?a=1`),
      ).toBe(false);
    },
  );

  it('attaching a webview is prevented', () => {
    expect(
      prevented(webContents().listeners.get('will-attach-webview'), ''),
    ).toBe(true);
  });

  it('opening a window is denied', () => {
    const { contents } = webContents();
    expect(handed(contents.setWindowOpenHandler)()).toEqual({
      action: 'deny',
    });
  });
});

describe('serving app:// (#256 AC1, AC3)', () => {
  const serve = () =>
    handed(protocol.handle, 1) as (request: Request) => Promise<Response>;

  it('answers a game file from disk with the shell’s policy and its status', async () => {
    net.fetch.mockResolvedValueOnce(
      new Response('<p>game</p>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    const response = await serve()(new Request(START_URL));
    expect(net.fetch).toHaveBeenLastCalledWith(
      pathToFileURL(join(GAME_ROOT, 'play/game/index.html')).toString(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBe(
      CONTENT_SECURITY_POLICY,
    );
    expect(response.headers.get('content-type')).toBe('text/html');
    expect(await response.text()).toBe('<p>game</p>');
  });

  it('answers 404 for a path that climbs out of the game', async () => {
    const calls = net.fetch.mock.calls.length;
    const response = await serve()(
      new Request(`${ORIGIN}/..%2f..%2fetc%2fpasswd`),
    );
    expect(response.status).toBe(404);
    expect(net.fetch.mock.calls).toHaveLength(calls);
  });

  it('keeps the status the file was read with', async () => {
    net.fetch.mockResolvedValueOnce(new Response('partial', { status: 206 }));
    const response = await serve()(new Request(`${ORIGIN}/a.js`));
    expect(response.status).toBe(206);
  });

  it('answers 404 when the file cannot be read', async () => {
    net.fetch.mockRejectedValueOnce(new Error('ERR_FILE_NOT_FOUND'));
    const response = await serve()(new Request(`${ORIGIN}/missing.js`));
    expect(response.status).toBe(404);
  });
});

describe('closing the last window quits (#256)', () => {
  it('quits when every window is closed', () => {
    electron.appListeners.get('window-all-closed')?.();
    expect(app.quit).toHaveBeenCalledTimes(1);
  });
});

/** Sends one request to main as the game's page would. */
function request(raw: unknown, url: string = START_URL): Promise<unknown> {
  const handler = electron.ipcHandlers.get('yawelo:request');
  if (handler === undefined) throw new Error('no yawelo:request handler');
  return handler(
    { senderFrame: { url } } as never,
    raw as never,
  ) as Promise<unknown>;
}

/** The game's window, as main.ts made it at load. */
function gameWindow() {
  const [window] = electron.windows;
  if (window === undefined) throw new Error('no window');
  return window;
}

describe('the game reaches the shell over yawelo:request (#257 AC1, AC4)', () => {
  it('keeps saves in the app data folder, under saves/', async () => {
    await request({
      channel: 'storage.set',
      key: 'start-choice',
      bytes: new Uint8Array([1, 2, 3]),
    });
    expect(loaded(app.getPath).calls).toEqual([['userData']]);
    expect(
      [...disk.files.keys()].map((path) =>
        path.slice(0, path.lastIndexOf('/')),
      ),
    ).toEqual(['/userData/saves']);
    await expect(
      request({ channel: 'storage.get', key: 'start-choice' }),
    ).resolves.toEqual(new Uint8Array([1, 2, 3]));
  });

  it('refuses a request from a page off app://yawelo', async () => {
    await expect(
      request({ channel: 'storage.keys' }, 'https://example.com/'),
    ).rejects.toThrow(
      'The shell refused a request from "https://example.com/"',
    );
  });

  it('shows a scheduled notification at its time, as the system’s own', async () => {
    vi.useFakeTimers({ now: 10_000 });
    try {
      await expect(
        request({
          channel: 'notifications.schedule',
          notification: {
            id: 'n',
            title: 'Yawelo',
            body: 'Back?',
            atMs: 11_000,
          },
        }),
      ).resolves.toEqual({ done: true });
      expect(electron.notifications).toHaveLength(0);
      vi.advanceTimersByTime(1_000);
      expect(electron.notifications.map((shown) => shown.options)).toEqual([
        { title: 'Yawelo', body: 'Back?' },
      ]);
      expect(electron.notifications[0]?.show).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the game hears what happens to its window on yawelo:event (#257 AC1)', () => {
  it('a minimised window tells the game it is hidden', () => {
    gameWindow().listeners.get('minimize')?.();
    expect(gameWindow().webContents.send.mock.calls).toEqual([
      ['yawelo:event', { kind: 'visibility', visible: false }],
    ]);
  });

  it('a window left tells the game to save', () => {
    gameWindow().listeners.get('blur')?.();
    expect(gameWindow().webContents.send.mock.calls).toEqual([
      ['yawelo:event', { kind: 'pageHide' }],
    ]);
  });

  // Last of main's own tests: once released, the shell quits freely.
  it('a quit waits for the game, then quits when it says it has saved (AC3)', async () => {
    const event = { preventDefault: vi.fn() };
    electron.appListeners.get('before-quit')?.(event as never);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(gameWindow().webContents.send.mock.calls).toEqual([
      ['yawelo:event', { kind: 'quit' }],
    ]);
    expect(app.quit).not.toHaveBeenCalled();
    await request({ channel: 'lifecycle.quitReady' });
    expect(app.quit).toHaveBeenCalledTimes(1);
  });
});

describe('a shell started after Electron is ready (#256 AC1)', () => {
  it('opens the window at once when Electron is already ready', async () => {
    const opened = electron.windows.length;
    app.isReady.mockReturnValueOnce(true);
    vi.resetModules();
    await import('../src/main.ts');
    expect(electron.windows).toHaveLength(opened + 1);
    expect(electron.windows.at(-1)?.loadURL.mock.calls).toEqual([[START_URL]]);
  });
});
