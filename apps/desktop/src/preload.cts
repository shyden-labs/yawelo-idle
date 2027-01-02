import type { BridgeKey, DesktopBridge } from './bridge.ts';

// A sandboxed preload is CommonJS, so Electron is taken with require.
const { contextBridge } = require('electron') as typeof import('electron');

/**
 * The sandboxed preload (#256 AC2): it gives the game one name, holding
 * only which shell it runs in, and nothing from Node or Electron.
 */
const key: BridgeKey = 'yaweloDesktop';
const bridge: DesktopBridge = { shell: 'electron' };
contextBridge.exposeInMainWorld(key, bridge);
