import { afterAll, beforeAll } from 'vitest';

/**
 * Node has no `crypto.subtle.timingSafeEqual`, workerd's constant-time
 * compare, which worker/webhook.ts calls. A unit test of that code calls this
 * in its body: a plain byte compare stands in for workerd's for the file's
 * tests, and is taken away after them (#1476).
 */
export function standInForTimingSafeEqual(): void {
  const workerds = Object.getOwnPropertyDescriptor(
    crypto.subtle,
    'timingSafeEqual',
  );
  beforeAll(() => {
    crypto.subtle.timingSafeEqual = (a, b) => {
      const left = bytesOf(a);
      const right = bytesOf(b);
      return (
        left.length === right.length &&
        left.every((byte, index) => byte === right[index])
      );
    };
  });
  afterAll(() => {
    if (workerds === undefined)
      Reflect.deleteProperty(crypto.subtle, 'timingSafeEqual');
    else Object.defineProperty(crypto.subtle, 'timingSafeEqual', workerds);
  });
}

/** The bytes `data` holds, whichever form it comes in. */
const bytesOf = (data: ArrayBuffer | ArrayBufferView): Uint8Array =>
  data instanceof ArrayBuffer
    ? new Uint8Array(data)
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
