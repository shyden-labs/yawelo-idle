/**
 * Reading what an answer left unread (#1352). The Worker answers some
 * requests before it reads their body: a size, limit or token refusal. Local
 * workerd may then drop the connection without saying so, and the client's
 * next request on it fails (`write EPIPE`, measured on CI in #1352). A server
 * that answers early should go on reading the body so the client sees the
 * answer and can reuse the connection (RFC 9112 §9.6); body-parser does the
 * same when it refuses a body as too large. Past a cap the rest is
 * cancelled, so an upload of any size costs the Worker at most the cap.
 */

/** The most of an unread body read before the rest is cancelled: four times the largest body any route takes (a save, 256 KiB). */
export const DRAIN_MAX_BYTES = 1_048_576;

/**
 * Reads `request`'s body, if nothing has read it, and throws the bytes away,
 * stopping once more than `maxBytes` have arrived and cancelling the rest.
 * Gives the bytes read. It never throws: a client that goes away mid-body
 * has nothing more to send, and nothing waits on this.
 */
export async function drainUnread(
  request: Request,
  maxBytes: number = DRAIN_MAX_BYTES,
): Promise<number> {
  if (request.body === null || request.bodyUsed) return 0;
  let read = 0;
  try {
    // Leaving the loop early cancels the stream, so the rest is never read.
    for await (const chunk of request.body as AsyncIterable<Uint8Array>) {
      read += chunk.length;
      if (read > maxBytes) return read;
    }
  } catch {
    // The client stopped sending: what arrived is all there is to read.
  }
  return read;
}

/** What the runtime gives a request to run work after its answer. */
export interface AfterAnswer {
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * `answer`'s response to `request`, then, after it, a read of whatever body
 * the answer left unread (`drainUnread`), so no answer waits on it.
 */
export async function answerThenDrain(
  request: Request,
  context: AfterAnswer,
  answer: (request: Request) => Promise<Response>,
): Promise<Response> {
  const response = await answer(request);
  context.waitUntil(drainUnread(request));
  return response;
}
