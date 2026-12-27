import { randomBytes } from 'node:crypto';
import { subscribe } from 'node:diagnostics_channel';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { SAVE_MAX_BYTES } from '../src/saves';
import { throughDoor } from './door';
import { onOwnConnection } from './own-connection';
import { migrated, SYNC } from './server';

/**
 * SCRATCH, never merged (#1352 AC1): how often an over-size save upload
 * loses its 413 to a write error. 100 attempts, counts printed.
 */
const server = createWorkerServer(SYNC);
let db: D1Database;
beforeAll(async () => {
  db = await migrated(server);
});
afterAll(async () => {
  await server.close();
});

/** A new device's token. */
async function newToken(): Promise<string> {
  const registered = await server.fetch(
    'https://sync.test/v1/devices',
    throughDoor({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }),
  );
  return ((await registered.json()) as { token: string }).token;
}

let connects = 0;
subscribe('undici:client:connected', () => {
  connects += 1;
});

it('counts D1 reads that fail after over-size writes on their own connection', async () => {
  await db.prepare('DELETE FROM rate_counts').run();
  const token = await newToken();
  const { url } = await server.listen();
  const outcomes: Record<string, number> = {};
  const before = connects;
  for (let n = 0; n < 200; n += 1) {
    await db.prepare('DELETE FROM rate_counts').run();
    let outcome: string;
    try {
      const over = await onOwnConnection(
        new URL('/v1/saves?course=en-id', url),
        {
          method: 'PUT',
          headers: throughDoor({
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/octet-stream',
              'if-none-match': '*',
            },
          }).headers,
          body: new Uint8Array(randomBytes(SAVE_MAX_BYTES + 1)),
        },
      );
      await db.prepare('SELECT 1').run();
      outcome = String(over.status);
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause;
      outcome = `threw ${cause?.code ?? (error as Error).message}`;
    }
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  console.log(
    `EPIPE-MEASURE ${JSON.stringify({ outcomes, pooledNewSockets: connects - before })}`,
  );
  expect(connects).toBeGreaterThanOrEqual(0);
}, 300_000);
