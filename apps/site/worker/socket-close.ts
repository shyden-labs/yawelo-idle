/**
 * Codes `close()` refuses to send: workerd accepts 1000 to 4999 except these
 * (Cloudflare, Workers runtime APIs, WebSockets, "close":
 * https://developers.cloudflare.com/workers/runtime-apis/websockets/#close).
 * 1005, 1006 and 1015 describe what happened locally and never go in a Close
 * frame (RFC 6455 section 7.4.1).
 */
const UNSENDABLE: ReadonlySet<number> = new Set([1004, 1005, 1006, 1015]);

/**
 * Replies to a hibernatable WebSocket's close, completing the closing
 * handshake as Cloudflare's Hibernation example does: the visitor's own code
 * and reason when they may be sent, otherwise no code (#1535).
 * https://developers.cloudflare.com/durable-objects/best-practices/websockets/#hibernation-example
 * The reply is still needed with `web_socket_auto_reply_to_close`, on by
 * default since compatibility date 2026-04-07 (the site's is 2026-10-20):
 * https://developers.cloudflare.com/workers/runtime-apis/websockets/#state-and-error-behavior
 */
export function answerClose(
  ws: Pick<WebSocket, 'close'>,
  code: number,
  reason: string,
): void {
  if (code >= 1000 && code < 5000 && !UNSENDABLE.has(code)) {
    ws.close(code, reason);
  } else {
    ws.close();
  }
}
