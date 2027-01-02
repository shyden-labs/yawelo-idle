import type { DesktopEvent } from '@yawelo-idle/platform';

/** How long a quit waits for the game's save before the shell closes anyway. */
export const QUIT_CEILING_MS = 5_000;

/** An event the shell may hold back: Electron's `close` and `before-quit`. */
export interface Preventable {
  preventDefault(): void;
}

/** What the lifecycle needs from Electron, injected so it can be tested. */
export interface LifecycleHost {
  /** The game's window: `minimize`, `hide`, `restore`, `show`, `blur`, `close`. */
  readonly window: {
    on(event: string, listener: (event: Preventable) => void): unknown;
  };
  /** The app: `before-quit`, and `quit()` once the game is ready. */
  readonly app: {
    on(event: string, listener: (event: Preventable) => void): unknown;
    quit(): void;
  };
  /** Sends one event to the game on `yawelo:event`. */
  send(event: DesktopEvent): void;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
  log(message: string): void;
}

export interface Lifecycle {
  /** The game has saved after `quit`: the shell closes. */
  quitReady(): void;
}

/**
 * Tells the game when its window is hidden, shown or left, and holds a quit
 * until the game has saved (#257 AC3).
 */
export function wireLifecycle(
  host: LifecycleHost,
  ceilingMs: number = QUIT_CEILING_MS,
): Lifecycle {
  const visibility = (visible: boolean) => () => {
    host.send({ kind: 'visibility', visible });
  };
  host.window.on('minimize', visibility(false));
  host.window.on('hide', visibility(false));
  host.window.on('restore', visibility(true));
  host.window.on('show', visibility(true));
  host.window.on('blur', () => {
    host.send({ kind: 'pageHide' });
  });

  /** `waiting` while the game saves; `released` once the shell may close. */
  let state: 'open' | 'waiting' | 'released' = 'open';
  let ceiling: unknown;

  const release = (): void => {
    state = 'released';
    host.app.quit();
  };

  // Closing the last window destroys the game before `before-quit` is
  // emitted, so the window's close is held the same way.
  const hold = (event: Preventable): void => {
    if (state === 'released') return;
    event.preventDefault();
    if (state === 'waiting') return;
    state = 'waiting';
    host.send({ kind: 'quit' });
    ceiling = host.setTimer(() => {
      host.log(
        `Quit went ahead after ${String(ceilingMs)} ms without the game's lifecycle.quitReady: its save may not have finished.`,
      );
      release();
    }, ceilingMs);
  };
  host.window.on('close', hold);
  host.app.on('before-quit', hold);

  return {
    quitReady() {
      if (state !== 'waiting') return;
      host.clearTimer(ceiling);
      release();
    },
  };
}
