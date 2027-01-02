import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { START_URL } from '../../apps/desktop/src/origin';
import {
  CEILING_MS,
  launchArgs,
  type LaunchDeps,
  pageUrlsFrom,
  shellOf,
  plainLaunch,
  type Shell,
} from '../../scripts/desktop-plain-launch';

/**
 * scripts/desktop-plain-launch.ts (#256): the built shell started as a player
 * starts it. In-process with the shell, DevTools and the clock stood in: a
 * unit test starts no process and opens no socket.
 */

const DEVTOOLS =
  'DevTools listening on ws://127.0.0.1:9222/devtools/browser/x\n';

interface FakeShell extends Shell {
  write(text: string): void;
  exit(code: number | null): void;
  killed: boolean;
}

function fakeShell(): FakeShell {
  let onStderr: (text: string) => void = () => undefined;
  let onExit: (code: number | null) => void = () => undefined;
  const shell: FakeShell = {
    killed: false,
    onStderr: (cb) => {
      onStderr = cb;
    },
    onExit: (cb) => {
      onExit = cb;
    },
    kill: () => {
      shell.killed = true;
    },
    write: (text) => {
      onStderr(text);
    },
    exit: (code) => {
      onExit(code);
    },
  };
  return shell;
}

/** Deps whose clock moves 250 ms per sleep; `step` runs before each poll. */
function deps(
  shell: FakeShell,
  pageUrls: LaunchDeps['pageUrls'],
  step: (poll: number) => void = () => undefined,
): LaunchDeps & { started: string[][] } {
  let clock = 0;
  let poll = 0;
  const started: string[][] = [];
  return {
    started,
    ci: false,
    start: (args) => {
      started.push(args);
      return shell;
    },
    pageUrls,
    now: () => {
      step(poll);
      poll += 1;
      return clock;
    },
    sleep: (ms) => {
      clock += ms;
      return Promise.resolve();
    },
  };
}

describe('launchArgs', () => {
  it('asks for a DevTools port and starts the desktop app', () => {
    expect(launchArgs(false)).toEqual([
      '--remote-debugging-port=0',
      'apps/desktop',
    ]);
  });

  it('turns the GPU off on CI, where xvfb has none', () => {
    expect(launchArgs(true)).toEqual([
      '--disable-gpu',
      '--remote-debugging-port=0',
      'apps/desktop',
    ]);
  });
});

describe('pageUrlsFrom', () => {
  it('reads the page targets from the DevTools list on the port', async () => {
    const fetchJson = vi.fn(() =>
      Promise.resolve([
        { type: 'page', url: START_URL },
        { type: 'service_worker', url: 'app://yawelo/sw.js' },
      ]),
    );
    await expect(pageUrlsFrom(fetchJson, '9222')).resolves.toEqual([START_URL]);
    expect(fetchJson).toHaveBeenCalledWith('http://127.0.0.1:9222/json/list');
  });
});

describe('plainLaunch', () => {
  it('passes when the game shows and stderr holds only the DevTools line', async () => {
    const shell = fakeShell();
    const d = deps(
      shell,
      () => Promise.resolve([START_URL]),
      (poll) => {
        if (poll === 0) shell.write(DEVTOOLS);
      },
    );
    const result = await plainLaunch({ ...d, ci: true });
    expect(result).toEqual({
      ok: true,
      lines: [
        `desktop plain launch: the game showed at ${START_URL}, stderr clean`,
      ],
    });
    expect(d.started).toEqual([launchArgs(true)]);
    expect(shell.killed).toBe(true);
  });

  it('fails naming any other stderr line, even when the game shows', async () => {
    const shell = fakeShell();
    const d = deps(
      shell,
      () => Promise.resolve([START_URL]),
      (poll) => {
        if (poll === 0)
          shell.write(`${DEVTOOLS}protocol: called before app is ready\n`);
      },
    );
    const result = await plainLaunch(d);
    expect(result.ok).toBe(false);
    expect(result.lines).toEqual([
      'desktop plain launch FAILED: shown',
      `pages seen: ${JSON.stringify([START_URL])}`,
      'stderr besides DevTools:\nprotocol: called before app is ready',
    ]);
  });

  it('fails naming the exit code when the shell exits before the game shows', async () => {
    const shell = fakeShell();
    const pageUrls = vi.fn(() => Promise.resolve([]));
    const d = deps(shell, pageUrls, (poll) => {
      if (poll === 0) shell.write('FATAL: sandbox\n');
      if (poll === 1) shell.exit(133);
    });
    const result = await plainLaunch(d);
    expect(result.lines).toEqual([
      'desktop plain launch FAILED: the shell exited (code 133) before the game showed',
      'pages seen: []',
      'stderr besides DevTools:\nFATAL: sandbox',
    ]);
    expect(pageUrls).not.toHaveBeenCalled();
  });

  it('fails at the ceiling when the page never reaches the game', async () => {
    const shell = fakeShell();
    const d = deps(
      shell,
      () => Promise.resolve(['about:blank']),
      (poll) => {
        if (poll === 0) shell.write(DEVTOOLS);
      },
    );
    const result = await plainLaunch(d);
    expect(result.lines).toEqual([
      `desktop plain launch FAILED: no page at ${START_URL} within ${String(CEILING_MS)} ms`,
      'pages seen: ["about:blank"]',
      'stderr besides DevTools:\n(none)',
    ]);
    expect(shell.killed).toBe(true);
  });

  it('keeps polling when DevTools cannot be read yet', async () => {
    const shell = fakeShell();
    const pageUrls = vi
      .fn<LaunchDeps['pageUrls']>()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValue([START_URL]);
    const d = deps(shell, pageUrls, (poll) => {
      if (poll === 0) shell.write(DEVTOOLS);
    });
    const result = await plainLaunch(d);
    expect(result.ok).toBe(true);
    expect(pageUrls).toHaveBeenCalledTimes(2);
    expect(pageUrls).toHaveBeenCalledWith('9222');
  });
});

describe('shellOf', () => {
  it('hands on stderr as text, the exit code, and kills the child', () => {
    const stderr = new EventEmitter();
    const child = Object.assign(new EventEmitter(), {
      stderr,
      kill: vi.fn(() => true),
    });
    const shell = shellOf(child);
    const text: string[] = [];
    const codes: (number | null)[] = [];
    shell.onStderr((t) => text.push(t));
    shell.onExit((code) => codes.push(code));
    stderr.emit('data', Buffer.from('DevTools listening'));
    child.emit('exit', 133);
    shell.kill();
    expect(text).toEqual(['DevTools listening']);
    expect(codes).toEqual([133]);
    expect(child.kill).toHaveBeenCalledOnce();
  });
});
