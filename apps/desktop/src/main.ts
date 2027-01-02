import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, net, protocol, session } from 'electron';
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
  void window.loadURL(START_URL);
}

if (app.isReady()) openWindow();
else app.once('ready', openWindow);
