import { describe, expect, it } from 'vitest';
import { DRAIN_MAX_BYTES, drainUnread } from '../../apps/sync-worker/src/drain';

/**
 * A body the Worker answered without reading is read and thrown away, up to
 * a cap (#1352): a server that answers early and leaves the upload unread
 * can have its connection dropped under the client, whose next request on
 * it then fails (RFC 9112 §9.6; body-parser reads such a body to its end
 * for the same reason). Past the cap the rest is cancelled, so a huge
 * upload costs the Worker no more than the cap.
 */

const CHUNK = 65_536;

/** A body of `chunks` chunks of `size` bytes, which says whether it was cancelled. */
function body(chunks: number, failAt?: number, size = CHUNK) {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled === failAt) {
        controller.error(new Error('the client went away'));
        return;
      }
      if (state.pulled === chunks) {
        controller.close();
        return;
      }
      state.pulled += 1;
      controller.enqueue(new Uint8Array(size));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  const request = new Request('https://sync.test/v1/saves', {
    method: 'PUT',
    body: stream,
    duplex: 'half',
  });
  return { request, state };
}

describe('reading an unread body (#1352)', () => {
  it('caps it at four times the largest body any route takes', () => {
    expect(DRAIN_MAX_BYTES).toBe(4 * 262_144);
  });

  it('reads a body under the cap to its end', async () => {
    const { request, state } = body(4);
    expect([await drainUnread(request), state.cancelled]).toEqual([
      4 * CHUNK,
      false,
    ]);
  });

  it('reads a body of exactly the cap to its end', async () => {
    const { request, state } = body(DRAIN_MAX_BYTES / CHUNK);
    expect([await drainUnread(request), state.cancelled]).toEqual([
      DRAIN_MAX_BYTES,
      false,
    ]);
  });

  it('stops past the cap and cancels the rest', async () => {
    const { request, state } = body(64);
    const read = await drainUnread(request, 4 * CHUNK);
    expect([read, state.cancelled, state.pulled < 64]).toEqual([
      5 * CHUNK,
      true,
      true,
    ]);
  });

  it('goes on reading at exactly the cap and stops at the chunk past it', async () => {
    // a cap of 10: chunks of 5 reach it at the 2nd and pass it at the 3rd
    const { request, state } = body(8, undefined, 5);
    expect([await drainUnread(request, 10), state.cancelled]).toEqual([
      15,
      true,
    ]);
  });

  it('reads nothing of a request with no body', async () => {
    expect(await drainUnread(new Request('https://sync.test/health'))).toBe(0);
  });

  it('reads nothing of a body already read', async () => {
    const { request } = body(2);
    await request.arrayBuffer();
    expect(await drainUnread(request)).toBe(0);
  });

  it('gives what it read when the client goes away mid-body, without throwing', async () => {
    const { request } = body(8, 3);
    expect(await drainUnread(request)).toBe(3 * CHUNK);
  });
});
