import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

/**
 * Starts the built shell, as a player does: in its own app data folder when
 * one is given, so a journey's saves are its own.
 */
async function launchShell(userData?: string): Promise<ElectronApplication> {
  // The CI runner's X server (xvfb) has no GPU, so Chromium's GPU process
  // fails to start and says so on stderr. There it is told there is none.
  const noGpu = process.env['CI'] ? ['--disable-gpu'] : [];
  // On Linux Playwright adds --no-sandbox unless told not to; a player's
  // launch has Chromium's sandbox on, so the suite keeps it on too (AC1).
  return electron.launch({
    args: [
      ...noGpu,
      ...(userData === undefined ? [] : [`--user-data-dir=${userData}`]),
      'apps/desktop',
    ],
    chromiumSandbox: true,
  });
}

test.beforeAll(async () => {
  shell = await launchShell();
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
async function game(window: Page = gameWindow): Promise<Page> {
  // The URL the page itself holds: Playwright's own record of the frame's URL
  // is left empty by a navigation the shell refuses in will-navigate.
  await expect.poll(() => window.evaluate(() => location.href)).toBe(START_URL);
  // Read from the page too: a locator waits for that refused navigation to
  // finish, which it never does (CI run 53257221129, the second call in the
  // navigation test). Visible here is what toBeVisible checks: rendered, not
  // hidden by CSS, and showing text.
  await expect
    .poll(() =>
      window.evaluate(() => {
        const legend = document.querySelector('fieldset legend');
        return (
          legend !== null &&
          legend.checkVisibility({ visibilityProperty: true }) &&
          legend.textContent.trim() !== ''
        );
      }),
    )
    .toBe(true);
  return window;
}

/**
 * Waits for a message a test provoked on purpose (a refusal it asserts), then
 * takes it out of the page's messages, so AC5 judges only unprovoked ones.
 */
async function provoked(pattern: RegExp): Promise<void> {
  await expect
    .poll(() => rendererMessages.some((message) => pattern.test(message)))
    .toBe(true);
  for (let index = rendererMessages.length - 1; index >= 0; index -= 1) {
    if (pattern.test(rendererMessages[index] ?? ''))
      rendererMessages.splice(index, 1);
  }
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
  // Chromium's own sandbox is on for the whole app, as a player's launch has it.
  const noSandbox = await shell.evaluate(({ app }) =>
    app.commandLine.hasSwitch('no-sandbox'),
  );
  expect(noSandbox).toBe(false);
  expect(preferences).toEqual({
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
  });
});

test('the preload adds one name to the page, yaweloDesktop, holding only its shell, invoke and onEvent (#256 AC2, #257)', async () => {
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
  // A function does not cross into Playwright, so each member is described.
  expect(
    await page.evaluate(() => {
      const bridge = (window as unknown as Record<string, object>)[
        'yaweloDesktop'
      ];
      return Object.entries(bridge ?? {}).map(
        ([name, value]: [string, unknown]) => [
          name,
          typeof value === 'function' ? 'function' : value,
        ],
      );
    }),
  ).toEqual([
    ['shell', 'electron'],
    ['invoke', 'function'],
    ['onEvent', 'function'],
  ]);
});

test('the game is served with the shell’s Content Security Policy, which refuses eval (AC3)', async () => {
  const page = await game();
  const policy = await shell.evaluate(async ({ net }, url) => {
    const response = await net.fetch(url);
    return response.headers.get('content-security-policy');
  }, START_URL);
  expect(policy).toBe(CONTENT_SECURITY_POLICY);
  // Playwright's evaluate is the DevTools protocol's Runtime.evaluate, whose
  // allowUnsafeEvalBlockedByCSP "bypasses CSP for this evaluation ...
  // Defaults to true" (devtools-protocol js_protocol.json). So the page's own
  // code tries eval: a button's click handler, pressed with a real click.
  await page.evaluate(() => {
    const probe = document.createElement('button');
    probe.id = 'eval-probe';
    probe.textContent = 'eval probe';
    probe.addEventListener('click', () => {
      try {
        // The test is that the page cannot: the policy refuses eval.
        eval('1');
        probe.dataset['result'] = 'ran';
      } catch (error) {
        probe.dataset['result'] =
          error instanceof EvalError ? 'EvalError' : String(error);
        probe.dataset['message'] = error instanceof Error ? error.message : '';
      }
    });
    document.body.append(probe);
  });
  const probe = page.locator('#eval-probe');
  await probe.click();
  await expect(probe).toHaveAttribute('data-result', 'EvalError');
  // Chromium puts the refusal in the error the page catches, not the console:
  // "Evaluating a string as JavaScript violates the following Content Security
  // Policy directive because 'unsafe-eval' is not an allowed source of script"
  // (Electron 45, CI run 53257221129).
  await expect(probe).toHaveAttribute(
    'data-message',
    /violates the following Content Security Policy directive because 'unsafe-eval' is not an allowed source of script/,
  );
  await page.evaluate(() => {
    document.querySelector('#eval-probe')?.remove();
  });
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
  // A shell of its own: after a refused navigation, Playwright counts the
  // window as navigating for good, and every later locator in it waits for
  // that (CI run 53257975664: AC4's toHaveText timed out in the shared window).
  const own = await launchShell();
  try {
    await refusesNavigation(own, await game(await own.firstWindow()));
  } finally {
    await own.close();
  }
});

/** A real click on a link off app://yawelo is refused, and the game stays. */
async function refusesNavigation(
  own: ElectronApplication,
  page: Page,
): Promise<void> {
  await own.evaluate(({ BrowserWindow }) => {
    const [first] = BrowserWindow.getAllWindows();
    const seen: boolean[] = [];
    (globalThis as Record<string, unknown>)['navigationsRefused'] = seen;
    first?.webContents.on('will-navigate', (event) => {
      seen.push(event.defaultPrevented);
    });
  });
  // A link off the origin, followed with a real click, as a player would.
  await page.evaluate(() => {
    const away = document.createElement('a');
    away.id = 'away-link';
    away.href = 'https://example.com/';
    away.textContent = 'away';
    document.body.append(away);
  });
  // The mouse itself: a locator's click then waits for the navigation to
  // finish, and a refused one never does.
  const link = await page.locator('#away-link').boundingBox();
  if (link === null) throw new Error('the link is not on screen');
  await page.mouse.click(link.x + link.width / 2, link.y + link.height / 2);
  await expect
    .poll(() =>
      own.evaluate(
        () => (globalThis as Record<string, unknown>)['navigationsRefused'],
      ),
    )
    .toEqual([true]);
  expect(
    await own.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.getURL(),
    ),
  ).toBe(START_URL);
  await game(page);
}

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
  await provoked(/Connecting to 'http:\/\/example\.com\/' violates/);
  await provoked(/Fetch API cannot load http:\/\/example\.com\//);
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

/** The keys kept in a shell's saves folder, decoded from their file names. */
function savedKeys(userData: string): string[] {
  return readdirSync(join(userData, 'saves'))
    .filter((name) => name.endsWith('.bin'))
    .map((name) =>
      Buffer.from(name.slice(0, -'.bin'.length), 'base64url').toString('utf8'),
    )
    .sort();
}

/** Resolves once the shell's process has exited. */
function exited(app: ElectronApplication): Promise<void> {
  return new Promise((resolve) => {
    const child = app.process();
    if (child.exitCode !== null || child.signalCode !== null) resolve();
    else
      child.once('exit', () => {
        resolve();
      });
  });
}

test('a choice made in the shell is saved in its app data folder, survives a quit and a kill, and the next launch opens with it (#257 AC1, AC3)', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'yawelo-desktop-'));
  const first = await launchShell(userData);
  expect(await first.evaluate(({ app }) => app.getPath('userData'))).toBe(
    userData,
  );
  const page = await game(await first.firstWindow());
  await page.getByLabel('Learn English').click();
  await page.getByLabel('Bahasa Indonesia', { exact: true }).click();
  await page
    .getByRole('button', { name: /^(Start playing|Mulai bermain)$/ })
    .click();
  await expect(
    page.getByRole('button', { name: 'good morning' }),
  ).toBeVisible();

  // The player quits: the shell asks the game to save and closes once it has.
  const quit = exited(first);
  await first.evaluate(({ app }) => {
    app.quit();
  });
  await quit;
  // start-choice is CHOICE_KEY in packages/ui/src/start-choice.ts.
  expect(savedKeys(userData)).toContain('start-choice');

  const second = await launchShell(userData);
  const resumed = await game(await second.firstWindow());
  await expect(resumed.locator('fieldset legend').first()).toHaveText(
    'Apa yang ingin Anda pelajari?',
  );
  // Killed with no chance to save: the last good save is still there.
  const killed = exited(second);
  second.process().kill('SIGKILL');
  await killed;
  expect(savedKeys(userData)).toContain('start-choice');

  const third = await launchShell(userData);
  const afterKill = await game(await third.firstWindow());
  await expect(afterKill.locator('fieldset legend').first()).toHaveText(
    'Apa yang ingin Anda pelajari?',
  );
  await third.close();
});
