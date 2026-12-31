import type { D1Database } from '@cloudflare/workers-types';
import type { TestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { SECRETS } from './door';

/** The deploy's secrets, as test-only values. */
const envOverrides = {
  RATE_KEY: bindings.text(SECRETS.RATE_KEY),
  DOOR_SECRET: bindings.text(SECRETS.DOOR_SECRET),
};

/** The dev sync Worker, as `cf build` built it (#1238). */
export const SYNC = { worker: 'apps/sync-worker@dev', envOverrides };

/** The test-only Worker that wraps it (injected-worker.ts). */
export const INJECTED = { worker: 'apps/sync-worker@injected', envOverrides };

/** Starts the server and returns its real local D1, every migration applied. */
export async function migrated(server: TestServer): Promise<D1Database> {
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('DB', {
    dir: new URL('../migrations', import.meta.url).pathname,
  });
  return (await worker.getEnv<{ DB: D1Database }>()).DB;
}
