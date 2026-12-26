/**
 * Reading what an answer left unread (#1352).
 */

/** The most of an unread body read before the rest is cancelled. */
export const DRAIN_MAX_BYTES = 1_048_576;

export function drainUnread(
  _request: Request,
  _maxBytes: number = DRAIN_MAX_BYTES,
): Promise<number> {
  throw new Error('drainUnread: not written yet (#1352)');
}
