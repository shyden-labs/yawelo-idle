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

it('counts the outcomes of 100 over-size uploads', async () => {
  await db.prepare('DELETE FROM rate_counts').run();
  const registered = await server.fetch(
    'https://sync.test/v1/devices',
    throughDoor({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }),
  );
  const { token } = (await registered.json()) as { token: string };
  const outcomes: Record<string, number> = {};
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await db.prepare('DELETE FROM rate_counts').run();
    let outcome: string;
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
      outcome = String(response.status);
      await response.arrayBuffer();
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause;
      outcome = `threw ${cause?.code ?? (error as Error).message}`;
    }
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  console.log(`EPIPE-MEASURE ${JSON.stringify(outcomes)}`);
  expect(Object.values(outcomes).reduce((a, b) => a + b, 0)).toBe(100);
}, 120_000);
