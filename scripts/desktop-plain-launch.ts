/**
 * The built desktop shell, started as a player starts it, with no Playwright
 * (#256, comment 8300329671). Electron's ESM guide: "only side effects from
 * the main process entry point's imports will execute before the `ready`
 * event", and `protocol.registerSchemesAsPrivileged` must run before it.
 * Playwright's launcher holds `ready` back, so the desktop suite cannot show
 * whether a plain launch registers the scheme in time; this does.
 *
 * Passes when the window shows the game at START_URL and the shell wrote
 * nothing to stderr but Chromium's own DevTools line. Fails naming what it
 * saw otherwise, or at the stated ceiling.
 *
 * Usage (on Linux CI, under a display and a session bus): dbus-run-session -- xvfb-run -a node scripts/desktop-plain-launch.ts
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { START_URL } from '../apps/desktop/src/origin.ts';

/** How long the game has to show before the check fails. */
export const CEILING_MS = 30_000;
const POLL_MS = 250;
const DEVTOOLS_LINE = /^DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//m;

/** The running shell, as the check sees it. */
export interface Shell {
  onStderr(listener: (text: string) => void): void;
  onExit(listener: (code: number | null) => void): void;
  kill(): void;
}

/** Everything the check reaches outside itself, so a unit test stands it in. */
export interface LaunchDeps {
  ci: boolean;
  start(args: string[]): Shell;
  pageUrls(port: string): Promise<string[]>;
  now(): number;
  sleep(ms: number): Promise<void>;
}

/** Electron's arguments: a DevTools port to read the page from, no GPU on CI (xvfb has none). */
export function launchArgs(ci: boolean): string[] {
  return [
    ...(ci ? ['--disable-gpu'] : []),
    '--remote-debugging-port=0',
    'apps/desktop',
  ];
}

/** The URLs of the page targets DevTools lists on `port`. */
export async function pageUrlsFrom(
  fetchJson: (url: string) => Promise<unknown>,
  port: string,
): Promise<string[]> {
  const targets = (await fetchJson(`http://127.0.0.1:${port}/json/list`)) as {
    type: string;
    url: string;
  }[];
  return targets.filter((t) => t.type === 'page').map((t) => t.url);
}

/** The parts of a spawned child the check uses. */
export interface ShellChild {
  stderr: { on(event: 'data', listener: (chunk: Buffer) => void): unknown };
  on(event: 'exit', listener: (code: number | null) => void): unknown;
  kill(): boolean;
}

/** A spawned Electron child, seen as a Shell. */
export function shellOf(child: ShellChild): Shell {
  return {
    onStderr: (listener) => {
      child.stderr.on('data', (chunk) => {
        listener(chunk.toString());
      });
    },
    onExit: (listener) => {
      child.on('exit', listener);
    },
    kill: () => {
      child.kill();
    },
  };
}

/** Starts the shell, waits for the game, and returns the verdict's lines. */
export async function plainLaunch(
  deps: LaunchDeps,
): Promise<{ ok: boolean; lines: string[] }> {
  const shell = deps.start(launchArgs(deps.ci));
  let stderr = '';
  shell.onStderr((text) => {
    stderr += text;
  });
  let exited: number | null | undefined;
  shell.onExit((code) => {
    exited = code;
  });

  let verdict = `no page at ${START_URL} within ${String(CEILING_MS)} ms`;
  let urls: string[] = [];
  const deadline = deps.now() + CEILING_MS;
  while (deps.now() < deadline) {
    if (exited !== undefined) {
      verdict = `the shell exited (code ${String(exited)}) before the game showed`;
      break;
    }
    const port = DEVTOOLS_LINE.exec(stderr)?.[1];
    if (port !== undefined) {
      try {
        urls = await deps.pageUrls(port);
      } catch {
        urls = [];
      }
      if (urls.includes(START_URL)) {
        verdict = 'shown';
        break;
      }
    }
    await deps.sleep(POLL_MS);
  }
  shell.kill();

  const other = stderr
    .split('\n')
    .filter((line) => line.trim() !== '' && !DEVTOOLS_LINE.test(line));
  if (verdict === 'shown' && other.length === 0) {
    return {
      ok: true,
      lines: [
        `desktop plain launch: the game showed at ${START_URL}, stderr clean`,
      ],
    };
  }
  return {
    ok: false,
    lines: [
      `desktop plain launch FAILED: ${verdict}`,
      `pages seen: ${JSON.stringify(urls)}`,
      `stderr besides DevTools:\n${other.join('\n') || '(none)'}`,
    ],
  };
}

if (import.meta.main) {
  const electron = createRequire(import.meta.url)(
    'electron',
  ) as unknown as string;
  const { ok, lines } = await plainLaunch({
    ci: Boolean(process.env['CI']),
    start: (args) =>
      shellOf(spawn(electron, args, { stdio: ['ignore', 'ignore', 'pipe'] })),
    pageUrls: (port) =>
      pageUrlsFrom(async (url) => (await fetch(url)).json(), port),
    now: () => Date.now(),
    sleep: (ms) => sleep(ms),
  });
  for (const line of lines) (ok ? console.log : console.error)(line);
  if (!ok) process.exitCode = 1;
}
