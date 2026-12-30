import { describe, expect, it, vi } from 'vitest';
import { answerClose } from './socket-close';

/**
 * The roadmap's reply when a visitor's live connection closes (#1535).
 * workerd's `close()` throws `InvalidAccessError` for a code it may not send
 * (Cloudflare, Workers runtime APIs, WebSockets, "close"): the stand-in
 * socket below throws the same way, so a reply that echoes a reserved code
 * fails here as it failed in Workers Logs.
 */
const RESERVED = new Set([1004, 1005, 1006, 1015]);

const socket = () => {
  const close = vi.fn((code?: number) => {
    if (
      code !== undefined &&
      (RESERVED.has(code) || code < 1000 || code > 4999)
    )
      throw new DOMException(
        `Invalid WebSocket close code: ${String(code)}.`,
        'InvalidAccessError',
      );
  });
  return { close };
};

describe('answering a closed live connection (#1535 AC1)', () => {
  it.each([
    [1004, 'a reserved code'],
    [1005, 'no status code'],
    [1006, 'a connection dropped without a close frame'],
    [1015, 'a failed TLS handshake'],
  ])('replies with no code to %i (%s), and does not throw', (code) => {
    const ws = socket();
    expect(() => {
      answerClose(ws, code, '');
    }).not.toThrow();
    expect(ws.close.mock.calls).toEqual([[]]);
  });

  it.each([1000, 1001, 3000, 4999])(
    'replies with the visitor’s own sendable code %i and reason',
    (code) => {
      const ws = socket();
      answerClose(ws, code, 'bye');
      expect(ws.close.mock.calls).toEqual([[code, 'bye']]);
    },
  );

  it.each([999, 5000])('replies with no code to %i, out of range', (code) => {
    const ws = socket();
    expect(() => {
      answerClose(ws, code, '');
    }).not.toThrow();
    expect(ws.close.mock.calls).toEqual([[]]);
  });
});
