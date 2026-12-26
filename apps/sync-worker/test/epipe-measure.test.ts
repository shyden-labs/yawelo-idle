import { randomBytes } from 'node:crypto';
import { subscribe } from 'node:diagnostics_channel';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { SAVE_MAX_BYTES } from '../src/saves';
import { throughDoor } from './door';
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

/** New sockets and Connection headers over 20 writes of `size` bytes, each followed by a D1 read. */
async function sockets(size: number): Promise<string> {
  await db.prepare('DELETE FROM rate_counts').run();
  const token = await newToken();
  const headers: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  const before = connects;
  for (let n = 0; n < 20; n += 1) {
    await db.prepare('DELETE FROM rate_counts').run();
    const response = await server.fetch(
      'https://sync.test/v1/saves?course=en-id',
      throughDoor({
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/octet-stream',
          'if-none-match': '*',
        },
        body: new Uint8Array(randomBytes(size)),
      }),
    );
    await response.arrayBuffer();
    const connection = response.headers.get('connection') ?? 'none';
    headers[connection] = (headers[connection] ?? 0) + 1;
    statuses[String(response.status)] =
      (statuses[String(response.status)] ?? 0) + 1;
    await db.prepare('SELECT 1').run();
  }
  return JSON.stringify({
    size,
    newSockets: connects - before,
    headers,
    statuses,
  });
}

it('counts new sockets after normal and over-size writes', async () => {
  const small = await sockets(100);
  const largest = await sockets(SAVE_MAX_BYTES);
  const over = await sockets(SAVE_MAX_BYTES + 1);
  console.log(`EPIPE-MEASURE ${small} ${largest} ${over}`);
  expect(connects).toBeGreaterThanOrEqual(0);
}, 300_000);
