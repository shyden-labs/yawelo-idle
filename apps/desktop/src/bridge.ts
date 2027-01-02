/**
 * The one thing the preload hands the game (#256 AC2): `window.yaweloDesktop`.
 * A type only, so the sandboxed preload imports nothing at run time but
 * Electron's `contextBridge`.
 */
export interface DesktopBridge {
  /** Which shell the game runs in. */
  readonly shell: 'electron';
}

/** The name the bridge has on the game's `window`. */
export type BridgeKey = 'yaweloDesktop';
