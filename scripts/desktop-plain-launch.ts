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

const CEILING_MS = 30_000;
const DEVTOOLS_LINE = /^DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//m;

const electron = createRequire(import.meta.url)(
  'electron',
) as unknown as string;
const noGpu = process.env['CI'] ? ['--disable-gpu'] : [];
const shell = spawn(
  electron,
  [...noGpu, '--remote-debugging-port=0', 'apps/desktop'],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
let stderr = '';
shell.stderr.on('data', (chunk: Buffer) => {
  stderr += chunk.toString();
});
let exited: number | null | undefined;
shell.on('exit', (code) => {
  exited = code;
});

async function pageUrls(port: string): Promise<string[]> {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = (await response.json()) as { type: string; url: string }[];
  return targets.filter((t) => t.type === 'page').map((t) => t.url);
}

let verdict = `no page at ${START_URL} within ${String(CEILING_MS)} ms`;
let urls: string[] = [];
const deadline = Date.now() + CEILING_MS;
while (Date.now() < deadline) {
  if (exited !== undefined) {
    verdict = `the shell exited (code ${String(exited)}) before the game showed`;
    break;
  }
  const port = DEVTOOLS_LINE.exec(stderr)?.[1];
  if (port !== undefined) {
    try {
      urls = await pageUrls(port);
    } catch {
      urls = [];
    }
    if (urls.includes(START_URL)) {
      verdict = 'shown';
      break;
    }
  }
  await sleep(250);
}
shell.kill();

const other = stderr
  .split('\n')
  .filter((line) => line.trim() !== '' && !DEVTOOLS_LINE.test(line));
if (verdict === 'shown' && other.length === 0) {
  console.log(
    `desktop plain launch: the game showed at ${START_URL}, stderr clean`,
  );
} else {
  console.error(`desktop plain launch FAILED: ${verdict}`);
  console.error(`pages seen: ${JSON.stringify(urls)}`);
  console.error(`stderr besides DevTools:\n${other.join('\n') || '(none)'}`);
  process.exitCode = 1;
}
