import { randomBytes } from 'node:crypto';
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

/** One over-size upload's outcome: its status, or what it threw. */
async function upload(token: string): Promise<string> {
  try {
    const response = await server.fetch(
      'https://sync.test/v1/saves?course=en-id',
      throughDoor({
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/octet-stream',
          'if-none-match': '*',
        },
        body: new Uint8Array(randomBytes(SAVE_MAX_BYTES + 1)),
      }),
    );
    await response.arrayBuffer();
    return String(response.status);
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return `threw ${cause?.code ?? (error as Error).message}`;
  }
}

it('counts the outcomes of 500 over-size uploads, four at a time', async () => {
  await db.prepare('DELETE FROM rate_counts').run();
  const tokens = [
    await newToken(),
    await newToken(),
    await newToken(),
    await newToken(),
  ];
  const outcomes: Record<string, number> = {};
  for (let round = 0; round < 125; round += 1) {
    await db.prepare('DELETE FROM rate_counts').run();
    const results = await Promise.all(tokens.map((token) => upload(token)));
    for (const outcome of results)
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  console.log(`EPIPE-MEASURE ${JSON.stringify(outcomes)}`);
  expect(Object.values(outcomes).reduce((a, b) => a + b, 0)).toBe(500);
}, 300_000);
