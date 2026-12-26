import { describe, expect, it } from 'vitest';
import type { OriginEnv } from '../../apps/door/worker/origin';
import type { SyncEnv } from '../../apps/sync-worker/src/routes';
import { serve } from '../../apps/sync-worker/src/serve';

/**
 * The sync Worker's entry (serve.ts) reads, after answering, any body the answer left
 * unread (#1352): a size, limit, token or door refusal answers before the
 * upload is read, and local workerd can then drop the connection under the
 * client's next request (`write EPIPE`, measured on CI). The read comes
 * before the answer goes: read after it, in `waitUntil`, workerd dropped
 * the connection on 169 of 200 such writes (#1353).
 */

/** A body of 3 chunks that counts how many were read. */
function upload() {
  const state = { pulled: 0, closed: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled === 3) {
        state.closed = true;
        controller.close();
        return;
      }
      state.pulled += 1;
      controller.enqueue(new Uint8Array(1024));
    },
  });
  return { body, state };
}

/** Sends `path` a PUT with a body through the entry: what came back, and how much of the body was read by then. */
async function send(path: string, door: OriginEnv) {
  // Neither answer here reaches D1: a refusal at the door, or 404.
  const env: SyncEnv & OriginEnv = {
    COMMIT: 'test',
    DB: {
      prepare: () => {
        throw new Error('D1 was read');
      },
      batch: () => Promise.reject(new Error('D1 was read')),
    },
    ...door,
  };
  const { body, state } = upload();
  const response = await serve(
    new Request(`https://sync.test${path}`, {
      method: 'PUT',
      body,
      duplex: 'half',
    }),
    env,
  );
  return { status: response.status, read: { ...state } };
}

describe('the sync Worker’s entry (#1352)', () => {
  it('reads to its end, before answering, a body a route never read', async () => {
    expect(await send('/v1/no-such-route', { DOOR_REQUIRED: 'false' })).toEqual(
      { status: 404, read: { pulled: 3, closed: true } },
    );
  });

  it('reads to its end, before answering, a body the door refused', async () => {
    expect(await send('/v1/saves', { DOOR_SECRET: 'the-door' })).toEqual({
      status: 403,
      read: { pulled: 3, closed: true },
    });
  });
});
