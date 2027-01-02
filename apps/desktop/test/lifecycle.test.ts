import { describe, expect, it } from 'vitest';
import type { DesktopEvent } from '@yawelo-idle/platform';
import {
  QUIT_CEILING_MS,
  wireLifecycle,
  type LifecycleHost,
  type Preventable,
} from '../src/lifecycle.ts';

/**
 * apps/desktop/src/lifecycle.ts (#257): the shell tells the game when its
 * window is hidden, shown or left, and holds a quit until the game has saved,
 * or until a ceiling, so a stuck game never stops the player quitting (AC3).
 */

type Listener = (event: Preventable) => void;

/** A stand-in for Electron's emitters, fired by hand. */
function emitter() {
  const listeners = new Map<string, Listener[]>();
  return {
    on: (event: string, listener: Listener): void => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    /** Fires `event`; returns whether a listener held it back. */
    emit: (event: string): boolean => {
      let prevented = false;
      for (const listener of listeners.get(event) ?? []) {
        listener({
          preventDefault: () => {
            prevented = true;
          },
        });
      }
      return prevented;
    },
  };
}

function fakeHost() {
  const window = emitter();
  const appEvents = emitter();
  const sent: DesktopEvent[] = [];
  const logs: string[] = [];
  const timers: { run: () => void; ms: number; cleared: boolean }[] = [];
  let quits = 0;
  const host: LifecycleHost = {
    window,
    app: {
      on: appEvents.on,
      quit: () => {
        quits += 1;
      },
    },
    send: (event) => sent.push(event),
    setTimer(run, ms) {
      const timer = { run, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) {
      (timer as { cleared: boolean }).cleared = true;
    },
    log: (message) => logs.push(message),
  };
  return {
    host,
    window,
    app: appEvents,
    sent,
    logs,
    timers,
    quits: () => quits,
  };
}

describe('wireLifecycle: the window tells the game what happens to it', () => {
  it.each([
    ['minimize', { kind: 'visibility', visible: false }],
    ['hide', { kind: 'visibility', visible: false }],
    ['restore', { kind: 'visibility', visible: true }],
    ['show', { kind: 'visibility', visible: true }],
    ['blur', { kind: 'pageHide' }],
  ] as const)('a window %s sends %j', (event, expected) => {
    const shell = fakeHost();
    wireLifecycle(shell.host);
    shell.window.emit(event);
    expect(shell.sent).toEqual([expected]);
  });

  it('sends nothing before the window does anything', () => {
    const shell = fakeHost();
    wireLifecycle(shell.host);
    expect(shell.sent).toEqual([]);
  });
});

describe('wireLifecycle: a quit waits for the game to save', () => {
  it.each(['before-quit', 'close'] as const)(
    'holds %s, tells the game to save and starts the ceiling',
    (event) => {
      const shell = fakeHost();
      wireLifecycle(shell.host);
      const from = event === 'close' ? shell.window : shell.app;
      expect(from.emit(event)).toBe(true);
      expect(shell.sent).toEqual([{ kind: 'quit' }]);
      expect(shell.timers.map((timer) => timer.ms)).toEqual([QUIT_CEILING_MS]);
      expect(shell.quits()).toBe(0);
    },
  );

  it('the ceiling is five seconds', () => {
    expect(QUIT_CEILING_MS).toBe(5_000);
  });

  it('takes the ceiling it is given', () => {
    const shell = fakeHost();
    wireLifecycle(shell.host, 250);
    shell.app.emit('before-quit');
    expect(shell.timers.map((timer) => timer.ms)).toEqual([250]);
  });

  it('closing the window and then the app quitting asks the game once', () => {
    const shell = fakeHost();
    wireLifecycle(shell.host);
    shell.window.emit('close');
    expect(shell.app.emit('before-quit')).toBe(true);
    expect(shell.sent).toEqual([{ kind: 'quit' }]);
    expect(shell.timers).toHaveLength(1);
  });

  it('quits once the game is ready, and stops the ceiling', () => {
    const shell = fakeHost();
    const lifecycle = wireLifecycle(shell.host);
    shell.app.emit('before-quit');
    lifecycle.quitReady();
    expect(shell.quits()).toBe(1);
    expect(shell.timers[0]?.cleared).toBe(true);
    expect(shell.logs).toEqual([]);
  });

  it('once released, lets the window close and the app quit', () => {
    const shell = fakeHost();
    const lifecycle = wireLifecycle(shell.host);
    shell.app.emit('before-quit');
    lifecycle.quitReady();
    expect(shell.window.emit('close')).toBe(false);
    expect(shell.app.emit('before-quit')).toBe(false);
    expect(shell.sent).toEqual([{ kind: 'quit' }]);
  });

  it('a second quitReady quits no second time', () => {
    const shell = fakeHost();
    const lifecycle = wireLifecycle(shell.host);
    shell.app.emit('before-quit');
    lifecycle.quitReady();
    lifecycle.quitReady();
    expect(shell.quits()).toBe(1);
  });

  it('a quitReady no quit asked for is ignored', () => {
    const shell = fakeHost();
    const lifecycle = wireLifecycle(shell.host);
    lifecycle.quitReady();
    expect(shell.quits()).toBe(0);
    expect(shell.app.emit('before-quit')).toBe(true);
  });

  it('at the ceiling quits anyway and logs what it waited for', () => {
    const shell = fakeHost();
    wireLifecycle(shell.host);
    shell.app.emit('before-quit');
    shell.timers[0]?.run();
    expect(shell.quits()).toBe(1);
    expect(shell.logs).toEqual([
      `Quit went ahead after ${String(QUIT_CEILING_MS)} ms without the game's lifecycle.quitReady: its save may not have finished.`,
    ]);
    expect(shell.app.emit('before-quit')).toBe(false);
  });

  it('a quitReady after the ceiling quits no second time', () => {
    const shell = fakeHost();
    const lifecycle = wireLifecycle(shell.host);
    shell.app.emit('before-quit');
    shell.timers[0]?.run();
    lifecycle.quitReady();
    expect(shell.quits()).toBe(1);
  });
});
