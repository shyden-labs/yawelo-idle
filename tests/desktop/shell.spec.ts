import { readFileSync } from 'node:fs';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import type { WebPreferences } from 'electron';
import {
  CONTENT_SECURITY_POLICY,
  ORIGIN,
  START_URL,
} from '../../apps/desktop/src/origin';

/**
 * The desktop shell (#256), driven as a player gets it: the built shell in
 * `apps/desktop` starts Electron, which opens the built game. Each test reads
 * one acceptance criterion in the game's own window, so a shell that never
 * loads the game fails every one of them by name.
 *
 * Not serial: one failure must not skip the rest (each is read red by name).
 * A failed test restarts the worker, and `beforeAll` launches a fresh shell.
 */

let shell: ElectronApplication;
let gameWindow: Page;
const rendererMessages: string[] = [];
const mainMessages: string[] = [];
const stderr: string[] = [];
const requests: string[] = [];

test.beforeAll(async () => {
  shell = await electron.launch({ args: ['apps/desktop'] });
  shell.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error')
      mainMessages.push(`${message.type()}: ${message.text()}`);
  });
  shell.process().stderr?.on('data', (chunk: Buffer) => {
    stderr.push(chunk.toString());
  });
  gameWindow = await shell.firstWindow();
  gameWindow.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error')
      rendererMessages.push(`${message.type()}: ${message.text()}`);
  });
  gameWindow.on('pageerror', (error) => {
    rendererMessages.push(`pageerror: ${error.message}`);
  });
  gameWindow.on('request', (request) => {
    requests.push(request.url());
  });
});

test.afterAll(async () => {
  await shell.close();
});

/** The game's window, once it shows the game's first screen. */
async function game(): Promise<Page> {
  await expect(gameWindow).toHaveURL(START_URL);
  await expect(gameWindow.locator('fieldset legend').first()).toBeVisible();
  return gameWindow;
}

test('the window opens the game at app://yawelo/play/game/ with context isolation and the sandbox on and Node off (AC1)', async () => {
  await game();
  const preferences = await shell.evaluate(({ BrowserWindow }) => {
    const [first] = BrowserWindow.getAllWindows();
    // Electron's own, untyped: what the window was made with, as Electron's
    // security warnings read it. Named if a release drops it.
    const contents = first?.webContents as unknown as
      { getLastWebPreferences?: () => WebPreferences } | undefined;
    if (typeof contents?.getLastWebPreferences !== 'function')
      throw new Error('webContents.getLastWebPreferences is gone');
    const last = contents.getLastWebPreferences();
    return {
      contextIsolation: last.contextIsolation,
      sandbox: last.sandbox,
      nodeIntegration: last.nodeIntegration,
      nodeIntegrationInWorker: last.nodeIntegrationInWorker,
      nodeIntegrationInSubFrames: last.nodeIntegrationInSubFrames,
    };
  });
  expect(preferences).toEqual({
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
  });
});

test('the preload adds one name to the page, yaweloDesktop, holding only { shell: "electron" } (AC2)', async () => {
  const page = await game();
  const inGame = await page.evaluate(() => Object.getOwnPropertyNames(window));
  // The same game in a window with the same settings and no preload: every
  // name the page itself makes is in both, so the difference is the preload's.
  const without = await shell.evaluate(async ({ BrowserWindow }, url) => {
    const bare = new BrowserWindow({
      show: false,
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    await bare.loadURL(url);
    const names: unknown = await bare.webContents.executeJavaScript(
      'Object.getOwnPropertyNames(window)',
    );
    bare.destroy();
    return names as string[];
  }, START_URL);
  expect(inGame.filter((name) => !without.includes(name))).toEqual([
    'yaweloDesktop',
  ]);
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, unknown>)['yaweloDesktop'],
    ),
  ).toEqual({ shell: 'electron' });
});

test('the game is served with the shell’s Content Security Policy, which refuses eval (AC3)', async () => {
  const page = await game();
  const policy = await shell.evaluate(async ({ net }, url) => {
    const response = await net.fetch(url);
    return response.headers.get('content-security-policy');
  }, START_URL);
  expect(policy).toBe(CONTENT_SECURITY_POLICY);
  expect(
    await page.evaluate(() => {
      try {
        // The test is that the page cannot: the policy refuses eval.
        eval('1');
        return 'ran';
      } catch (error) {
        return error instanceof EvalError ? 'EvalError' : String(error);
      }
    }),
  ).toBe('EvalError');
});

test('the window keeps web security on: no insecure content, no experimental or Blink features, no webview (AC3)', async () => {
  await game();
  const preferences = await shell.evaluate(({ BrowserWindow }) => {
    const [first] = BrowserWindow.getAllWindows();
    // Electron's own, untyped: what the window was made with, as Electron's
    // security warnings read it. Named if a release drops it.
    const contents = first?.webContents as unknown as
      { getLastWebPreferences?: () => WebPreferences } | undefined;
    if (typeof contents?.getLastWebPreferences !== 'function')
      throw new Error('webContents.getLastWebPreferences is gone');
    const last = contents.getLastWebPreferences();
    return {
      webSecurity: last.webSecurity,
      allowRunningInsecureContent: last.allowRunningInsecureContent,
      experimentalFeatures: last.experimentalFeatures,
      enableBlinkFeatures: last.enableBlinkFeatures ?? '',
      webviewTag: last.webviewTag,
    };
  });
  expect(preferences).toEqual({
    webSecurity: true,
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
    enableBlinkFeatures: '',
    webviewTag: false,
  });
});

test('the game cannot navigate its window off app://yawelo (AC3)', async () => {
  const page = await game();
  await shell.evaluate(({ BrowserWindow }) => {
    const [first] = BrowserWindow.getAllWindows();
    const seen: boolean[] = [];
    (globalThis as Record<string, unknown>)['navigationsRefused'] = seen;
    first?.webContents.on('will-navigate', (event) => {
      seen.push(event.defaultPrevented);
    });
  });
  await page.evaluate(() => {
    window.location.href = 'https://example.com/';
  });
  await expect
    .poll(() =>
      shell.evaluate(
        () => (globalThis as Record<string, unknown>)['navigationsRefused'],
      ),
    )
    .toEqual([true]);
  await expect(page).toHaveURL(START_URL);
});

test('the game cannot open a window (AC3)', async () => {
  const page = await game();
  expect(
    await page.evaluate(() => window.open('https://example.com/') === null),
  ).toBe(true);
  expect(shell.windows()).toHaveLength(1);
});

test('the shell grants the game no permission: notifications and location are denied, and asking for a location is refused (AC3)', async () => {
  const page = await game();
  expect(
    await page.evaluate(async () => [
      (await navigator.permissions.query({ name: 'notifications' })).state,
      (await navigator.permissions.query({ name: 'geolocation' })).state,
    ]),
  ).toEqual(['denied', 'denied']);
  expect(
    await page.evaluate(
      () =>
        new Promise<number | 'granted'>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              resolve('granted');
            },
            (error) => {
              resolve(error.code);
            },
          );
        }),
    ),
  ).toBe(1); // GeolocationPositionError.PERMISSION_DENIED
});

test('no remote module: none in the main process, none installed, no require or process in the page (AC3)', async () => {
  const page = await game();
  expect(await shell.evaluate((main) => 'remote' in main)).toBe(false);
  expect(readFileSync('package-lock.json', 'utf8')).not.toContain(
    '@electron/remote',
  );
  expect(
    await page.evaluate(() => [
      typeof (globalThis as Record<string, unknown>)['require'],
      typeof (globalThis as Record<string, unknown>)['process'],
    ]),
  ).toEqual(['undefined', 'undefined']);
});

test('every request the game makes stays on app://yawelo, and it cannot fetch over http (AC3)', async () => {
  const page = await game();
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter((url) => !url.startsWith(`${ORIGIN}/`))).toEqual([]);
  expect(
    await page.evaluate(async () => {
      try {
        await fetch('http://example.com/');
        return 'fetched';
      } catch {
        return 'refused';
      }
    }),
  ).toBe('refused');
});

test('the first screen asks what to learn (AC4)', async () => {
  const page = await game();
  await expect(page.locator('fieldset legend').first()).toHaveText(
    'What do you want to learn?',
  );
});

test('the shell runs with no warning or error in the page, the main process or stderr (AC5)', async () => {
  await game();
  expect(rendererMessages).toEqual([]);
  expect(mainMessages).toEqual([]);
  expect(stderr.join('')).toBe('');
});
