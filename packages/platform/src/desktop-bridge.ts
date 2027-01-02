import type { LocalNotification, Outcome, Unsubscribe } from './platform.ts';

/**
 * What passes between the game and the desktop shell's main process (#257).
 * Types only: the main process checks every request against its own Zod
 * schema (apps/desktop/src/ipc-schema.ts, AC4), which is typed against these.
 */

/** The one channel requests travel on. */
export type DesktopRequestChannel = 'yawelo:request';
/** The one channel the main process's events travel on. */
export type DesktopEventChannel = 'yawelo:event';

export type DesktopRequest =
  | { readonly channel: 'storage.get'; readonly key: string }
  | {
      readonly channel: 'storage.set';
      readonly key: string;
      readonly bytes: Uint8Array;
    }
  | { readonly channel: 'storage.delete'; readonly key: string }
  | { readonly channel: 'storage.keys' }
  | {
      readonly channel: 'notifications.schedule';
      readonly notification: LocalNotification;
    }
  | { readonly channel: 'notifications.cancel'; readonly id: string }
  /** The game has saved after a quit event: the shell may close. */
  | { readonly channel: 'lifecycle.quitReady' };

/** What each request resolves to. */
export interface DesktopResponses {
  readonly 'storage.get': Uint8Array | undefined;
  readonly 'storage.set': undefined;
  readonly 'storage.delete': undefined;
  readonly 'storage.keys': readonly string[];
  readonly 'notifications.schedule': Outcome;
  readonly 'notifications.cancel': Outcome;
  readonly 'lifecycle.quitReady': undefined;
}

export type DesktopEvent =
  /** The window was minimised or hidden (`false`), or restored or shown. */
  | { readonly kind: 'visibility'; readonly visible: boolean }
  /** The window lost focus: the game saves. */
  | { readonly kind: 'pageHide' }
  /** The player is quitting: the game saves, then sends `lifecycle.quitReady`. */
  | { readonly kind: 'quit' };

/** `window.yaweloDesktop`, as the sandboxed preload hands it to the game. */
export interface DesktopBridge {
  /** Which shell the game runs in. */
  readonly shell: 'electron';
  invoke<R extends DesktopRequest>(
    request: R,
  ): Promise<DesktopResponses[R['channel']]>;
  onEvent(listener: (event: DesktopEvent) => void): Unsubscribe;
}
