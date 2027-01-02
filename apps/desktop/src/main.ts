import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { DesktopEvent, DesktopEventChannel } from '@yawelo-idle/platform';
import {
  app,
  BrowserWindow,
  ipcMain,
  net,
  Notification,
  protocol,
  session,
} from 'electron';
import { createFileStorage } from './file-storage.ts';
import { registerDesktopIpc } from './ipc.ts';
import { wireLifecycle } from './lifecycle.ts';
import { createNotifier } from './notifier.ts';
import {
  CONTENT_SECURITY_POLICY,
  SCHEME,
  START_URL,
  assetPath,
  isAppUrl,
} from './origin.ts';

/**
 * The desktop shell's main process (#256): one window showing the built web
 * game from the shell's own `app://yawelo` origin, with Electron's security
 * checklist applied (https://www.electronjs.org/docs/latest/tutorial/security).
 */

const here = dirname(fileURLToPath(import.meta.url));
/** The built game, copied here by scripts/copy-game.ts. */
const GAME_ROOT = join(here, 'game');
/** The sandboxed preload, emitted beside this file. */
const PRELOAD = join(here, 'preload.cjs');
/** The channel the game hears the shell's events on (#257). */
const EVENT: DesktopEventChannel = 'yawelo:event';

/**
 * The timers the shell's services run on, read at each call so a test's fake
 * timers reach them.
 */
const setTimer = (run: () => void, ms: number): unknown => setTimeout(run, ms);
const clearTimer = (timer: unknown): void => {
  clearTimeout(timer as ReturnType<typeof setTimeout>);
};

// A standard, secure scheme (checklist item 18, never file://), registered
// before the app is ready, as Electron requires.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

/** Answers one app:// request from the game's files, with the shell's CSP. */
async function serve(request: Request): Promise<Response> {
  const file = assetPath(GAME_ROOT, request.url);
  if (file === null) return new Response(null, { status: 404 });
  let response: Response;
  try {
    response = await net.fetch(pathToFileURL(file).toString());
  } catch {
    return new Response(null, { status: 404 });
  }
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  return new Response(response.body, { status: response.status, headers });
}

// Every web contents the shell makes, the game's and any other, stays on the
// shell's origin, opens no window and attaches no webview (items 13 to 15).
app.on('web-contents-created', (_event, contents) => {
  const keepOnOrigin = (event: { preventDefault: () => void }, url: string) => {
    if (!isAppUrl(url)) event.preventDefault();
  };
  contents.on('will-navigate', keepOnOrigin);
  contents.on('will-redirect', keepOnOrigin);
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.on('window-all-closed', () => {
  app.quit();
});

/**
 * Serves app:// and opens the one window, once Electron is ready. Started by
 * an isReady check and the ready event (Electron's documented alternative to
 * whenReady), not by a top-level await: that held Electron's start-up under
 * Playwright's launcher, so the window never opened (CI run 53256299605).
 */
function openWindow(): void {
  protocol.handle(SCHEME, serve);
  // No permission is granted, asked or checked (item 5).
  session.defaultSession.setPermissionRequestHandler(
    (_contents, _permission, callback) => {
      callback(false);
    },
  );
  session.defaultSession.setPermissionCheckHandler(() => false);

  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: PRELOAD,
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

  // The game's saves, notifications and lifecycle (#257): saves go under the
  // app data folder Electron picks for each system, in saves/.
  const lifecycle = wireLifecycle({
    window,
    app,
    send: (event: DesktopEvent) => {
      window.webContents.send(EVENT, event);
    },
    setTimer,
    clearTimer,
    log: (message) => {
      console.error(message);
    },
  });
  registerDesktopIpc(ipcMain, {
    storage: createFileStorage(join(app.getPath('userData'), 'saves'), fs),
    notifier: createNotifier({
      now: () => Date.now(),
      setTimer,
      clearTimer,
      show: (notification) => {
        new Notification(notification).show();
      },
      supported: () => Notification.isSupported(),
    }),
    quitReady: () => {
      lifecycle.quitReady();
    },
  });
  void window.loadURL(START_URL);
}

if (app.isReady()) openWindow();
else app.once('ready', openWindow);
