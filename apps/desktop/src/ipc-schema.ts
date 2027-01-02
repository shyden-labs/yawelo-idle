import type { DesktopRequest } from '@yawelo-idle/platform';
import { z } from 'zod';

/**
 * Every request the main process accepts from the game (#257 AC4), typed
 * against the platform's DesktopRequest. Objects are strict: an unknown
 * channel or an extra field is refused.
 */

const key = z.string().min(1).max(256);
const text = z.string().max(1_000);

export const DESKTOP_REQUEST = z.discriminatedUnion('channel', [
  z.strictObject({ channel: z.literal('storage.get'), key }),
  z.strictObject({
    channel: z.literal('storage.set'),
    key,
    bytes: z.instanceof(Uint8Array),
  }),
  z.strictObject({ channel: z.literal('storage.delete'), key }),
  z.strictObject({ channel: z.literal('storage.keys') }),
  z.strictObject({
    channel: z.literal('notifications.schedule'),
    notification: z.strictObject({
      id: key,
      title: text,
      body: text,
      atMs: z.number(),
    }),
  }),
  z.strictObject({ channel: z.literal('notifications.cancel'), id: key }),
  z.strictObject({ channel: z.literal('lifecycle.quitReady') }),
]) satisfies z.ZodType<DesktopRequest>;

/** The channels the main process knows, for naming a refused one. */
export const KNOWN_CHANNELS: ReadonlySet<string> = new Set(
  DESKTOP_REQUEST.options.map((option) => option.shape.channel.value),
);
