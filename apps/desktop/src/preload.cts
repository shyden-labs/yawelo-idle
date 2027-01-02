import type {
  DesktopBridge,
  DesktopEvent,
  DesktopEventChannel,
  DesktopRequestChannel,
} from '@yawelo-idle/platform' with { 'resolution-mode': 'import' };
import type { BridgeKey } from './bridge.ts';

// A sandboxed preload is CommonJS, so Electron is taken with require; it
// cannot require the platform package, so the channel names are written
// here, typed against the package's.
const { contextBridge, ipcRenderer } =
  require('electron') as typeof import('electron');

const REQUEST: DesktopRequestChannel = 'yawelo:request';
const EVENT: DesktopEventChannel = 'yawelo:event';

/**
 * The sandboxed preload (#256 AC2, #257): it gives the game one name,
 * holding which shell it runs in and the two ways to reach the main
 * process, and nothing else from Node or Electron.
 */
const key: BridgeKey = 'yaweloDesktop';
const bridge: DesktopBridge = {
  shell: 'electron',
  invoke: (request) => ipcRenderer.invoke(REQUEST, request),
  onEvent(listener) {
    const forward = (_event: unknown, payload: DesktopEvent) => {
      listener(payload);
    };
    ipcRenderer.on(EVENT, forward);
    return () => {
      ipcRenderer.removeListener(EVENT, forward);
    };
  },
};
contextBridge.exposeInMainWorld(key, bridge);
