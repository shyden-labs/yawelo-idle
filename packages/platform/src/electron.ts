import type { DesktopBridge } from './desktop-bridge.ts';
import type { Platform } from './platform.ts';

/** One full turn of the event loop, so writes started after an await begin. */
const nextTurn = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * The game's Platform inside the desktop shell (#257). Storage and
 * notifications are the main process's, reached over `bridge`; lifecycle
 * comes from the shell's events; every other member is `base`'s, the web
 * platform's. On quit it runs the page-hide listeners, waits until a full
 * turn passes with no write in flight, then tells the shell it may close
 * (AC3). The shell stops waiting after its own ceiling.
 */
export function createElectronPlatform(
  bridge: DesktopBridge,
  base: Platform,
): Platform {
  const inFlight = new Set<Promise<unknown>>();
  const track = <T>(write: Promise<T>): Promise<T> => {
    inFlight.add(write);
    const forget = (): void => {
      inFlight.delete(write);
    };
    write.then(forget, forget);
    return write;
  };

  const visibilityListeners = new Set<(visible: boolean) => void>();
  const pageHideListeners = new Set<() => void>();
  let visible = true;

  const pageHide = (): void => {
    for (const listener of [...pageHideListeners]) listener();
  };

  const quit = async (): Promise<void> => {
    pageHide();
    for (;;) {
      await nextTurn();
      if (inFlight.size === 0) break;
      await Promise.allSettled([...inFlight]);
    }
    await bridge.invoke({ channel: 'lifecycle.quitReady' });
  };

  bridge.onEvent((event) => {
    switch (event.kind) {
      case 'visibility':
        if (event.visible === visible) return;
        visible = event.visible;
        for (const listener of [...visibilityListeners]) listener(visible);
        return;
      case 'pageHide':
        pageHide();
        return;
      case 'quit':
        void quit();
        return;
    }
  });

  return {
    ...base,
    storage: {
      get: (key) => bridge.invoke({ channel: 'storage.get', key }),
      set: (key, bytes) =>
        track(bridge.invoke({ channel: 'storage.set', key, bytes })),
      delete: (key) => track(bridge.invoke({ channel: 'storage.delete', key })),
      keys: () => bridge.invoke({ channel: 'storage.keys' }),
    },
    notifications: {
      schedule: (notification) =>
        bridge.invoke({ channel: 'notifications.schedule', notification }),
      cancel: (id) => bridge.invoke({ channel: 'notifications.cancel', id }),
    },
    lifecycle: {
      onVisibility(listener) {
        visibilityListeners.add(listener);
        return () => {
          visibilityListeners.delete(listener);
        };
      },
      onPageHide(listener) {
        pageHideListeners.add(listener);
        return () => {
          pageHideListeners.delete(listener);
        };
      },
    },
  };
}
