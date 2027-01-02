import type {
  DesktopRequestChannel,
  LocalNotification,
  Outcome,
  PlatformStorage,
} from '@yawelo-idle/platform';
import { DESKTOP_REQUEST, KNOWN_CHANNELS } from './ipc-schema.ts';
import { isAppUrl } from './origin.ts';

/** What the main process does for the game's requests. */
export interface DesktopServices {
  readonly storage: PlatformStorage;
  readonly notifier: {
    schedule(notification: LocalNotification): Outcome;
    cancel(id: string): Outcome;
  };
  /** The game has saved after a quit event. */
  quitReady(): void;
}

const REQUEST_CHANNEL: DesktopRequestChannel = 'yawelo:request';

/** Says what was refused without echoing the request's contents. */
function refusal(raw: unknown): Error {
  const channel =
    typeof raw === 'object' && raw !== null && 'channel' in raw
      ? raw.channel
      : undefined;
  if (typeof channel === 'string' && !KNOWN_CHANNELS.has(channel))
    return new Error(
      `The shell refused a request on an unknown channel: ${JSON.stringify(channel)}`,
    );
  return new Error(
    typeof channel === 'string'
      ? `The shell refused a malformed ${channel} request`
      : 'The shell refused a request with no channel',
  );
}

/**
 * Checks one request from the game against DESKTOP_REQUEST and carries it
 * out (#257 AC4); anything else is refused before any service is reached.
 */
export async function handleDesktopRequest(
  raw: unknown,
  services: DesktopServices,
): Promise<unknown> {
  const parsed = DESKTOP_REQUEST.safeParse(raw);
  if (!parsed.success) throw refusal(raw);
  const request = parsed.data;
  switch (request.channel) {
    case 'storage.get':
      return services.storage.get(request.key);
    case 'storage.set':
      return services.storage.set(request.key, request.bytes);
    case 'storage.delete':
      return services.storage.delete(request.key);
    case 'storage.keys':
      return services.storage.keys();
    case 'notifications.schedule':
      return services.notifier.schedule(request.notification);
    case 'notifications.cancel':
      return services.notifier.cancel(request.id);
    case 'lifecycle.quitReady':
      services.quitReady();
      return undefined;
  }
}

/** The part of Electron's ipcMain the shell uses. */
export interface RequestReceiver {
  handle(
    channel: string,
    listener: (
      event: { readonly senderFrame: { readonly url: string } | null },
      raw: unknown,
    ) => Promise<unknown>,
  ): void;
}

/**
 * Listens on the one request channel, answering only the game's own page
 * (Electron's security checklist, item 17: validate every IPC sender).
 */
export function registerDesktopIpc(
  ipcMain: RequestReceiver,
  services: DesktopServices,
): void {
  ipcMain.handle(REQUEST_CHANNEL, async (event, raw) => {
    const url = event.senderFrame?.url;
    if (url === undefined || !isAppUrl(url))
      throw new Error(
        `The shell refused a request from ${url === undefined ? 'a frame already gone' : JSON.stringify(url)}`,
      );
    return handleDesktopRequest(raw, services);
  });
}
