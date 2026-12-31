import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classifyEvent, verifySignature } from './webhook';

/**
 * The webhook's door (#341, spec §5.2 item 2), in the unit suite (#1476): the
 * roadmap tests run it inside workerd under Cloudflare's Vitest plugin, which
 * the coverage figure leaves out (Shyden, 2026-12-29), so its lines are
 * counted here. The vector is GitHub's own, from "Validating webhook
 * deliveries" (read 2026-10-06), so the verifier is held to an answer it did
 * not compute. Node has no `crypto.subtle.timingSafeEqual`, workerd's
 * constant-time compare, so a plain byte compare stands in for it.
 */
const SECRET = "It's a Secret to Everybody";
const BODY = 'Hello, World!';
const DIGEST =
  '757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17';
const SIGNATURE = `sha256=${DIGEST}`;

/** The bytes `data` holds, whichever form it comes in. */
const bytesOf = (data: ArrayBuffer | ArrayBufferView): Uint8Array =>
  data instanceof ArrayBuffer
    ? new Uint8Array(data)
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

const workerdCompare = Object.getOwnPropertyDescriptor(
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
  if (workerdCompare === undefined)
    Reflect.deleteProperty(crypto.subtle, 'timingSafeEqual');
  else Object.defineProperty(crypto.subtle, 'timingSafeEqual', workerdCompare);
});

/** The digest with the hex digit at `index` changed to another one. */
const flipped = (index: number): string =>
  DIGEST.slice(0, index) +
  (DIGEST[index] === '0' ? '1' : '0') +
  DIGEST.slice(index + 1);

describe('verifySignature', () => {
  it('accepts GitHub’s own signature over the exact body', async () => {
    expect(await verifySignature(SECRET, BODY, SIGNATURE)).toBe(true);
  });

  it('accepts the same signature over the body given as bytes', async () => {
    const bytes = new TextEncoder().encode(BODY);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
    expect(await verifySignature(SECRET, buffer, SIGNATURE)).toBe(true);
  });

  it('refuses a signature made with another secret', async () => {
    expect(await verifySignature('another secret', BODY, SIGNATURE)).toBe(
      false,
    );
  });

  it('refuses the right signature over a body with one byte changed', async () => {
    expect(await verifySignature(SECRET, 'Hello, World?', SIGNATURE)).toBe(
      false,
    );
  });

  it('refuses a signature with its first hex digit changed', async () => {
    expect(await verifySignature(SECRET, BODY, `sha256=${flipped(0)}`)).toBe(
      false,
    );
  });

  it('refuses a signature with its last hex digit changed', async () => {
    expect(await verifySignature(SECRET, BODY, `sha256=${flipped(63)}`)).toBe(
      false,
    );
  });

  it('refuses a delivery with no signature header', async () => {
    expect(await verifySignature(SECRET, BODY, null)).toBe(false);
  });

  it('refuses the SHA-1 header form', async () => {
    expect(await verifySignature(SECRET, BODY, `sha1=${DIGEST}`)).toBe(false);
  });

  it('refuses a digest one hex digit short', async () => {
    expect(await verifySignature(SECRET, BODY, SIGNATURE.slice(0, -1))).toBe(
      false,
    );
  });

  it('refuses the right digest in upper case, which GitHub never sends', async () => {
    expect(
      await verifySignature(SECRET, BODY, `sha256=${DIGEST.toUpperCase()}`),
    ).toBe(false);
  });

  it('refuses every delivery when the secret is empty, since anyone can sign with an empty key', async () => {
    expect(await verifySignature('', BODY, SIGNATURE)).toBe(false);
  });

  it('refuses every delivery when the secret is missing', async () => {
    expect(await verifySignature(undefined, BODY, SIGNATURE)).toBe(false);
  });
});

describe('classifyEvent', () => {
  const board = { id: 'PVT_board', repo: 'shyden-labs/game' };

  it('answers a ping without a read', () => {
    expect(
      classifyEvent('ping', { zen: 'Keep it logically awesome.' }, board),
    ).toBe('ping');
  });

  it('reads the board for an issue event from the board’s repository', () => {
    expect(
      classifyEvent(
        'issues',
        { repository: { full_name: 'shyden-labs/game' } },
        board,
      ),
    ).toBe('read');
  });

  it('ignores an issue event from another repository in the org', () => {
    expect(
      classifyEvent(
        'issues',
        { repository: { full_name: 'shyden-labs/ShyTalk' } },
        board,
      ),
    ).toBe('ignore');
  });

  it('ignores an issue event that names no repository', () => {
    expect(classifyEvent('issues', {}, board)).toBe('ignore');
  });

  it('reads the board for an item event on this board', () => {
    expect(
      classifyEvent(
        'projects_v2_item',
        { projects_v2_item: { project_node_id: 'PVT_board' } },
        board,
      ),
    ).toBe('read');
  });

  it('ignores an item event on another org board, such as ShyTalk’s', () => {
    expect(
      classifyEvent(
        'projects_v2_item',
        { projects_v2_item: { project_node_id: 'PVT_shytalk' } },
        board,
      ),
    ).toBe('ignore');
  });

  it('ignores an item event that names no board', () => {
    expect(
      classifyEvent('projects_v2_item', { projects_v2_item: null }, board),
    ).toBe('ignore');
  });

  it('ignores an event it was not subscribed for', () => {
    expect(
      classifyEvent(
        'push',
        { repository: { full_name: 'shyden-labs/game' } },
        board,
      ),
    ).toBe('ignore');
  });

  it('ignores a payload that is not an object', () => {
    expect(classifyEvent('issues', 'not an object', board)).toBe('ignore');
  });
});
