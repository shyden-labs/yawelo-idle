import { createTestServer, type TestServer } from '@cloudflare/test-server';
import { coveredServer, type ServedWorker } from './covered-server';
import { buildFolders } from './worker-builds';

/**
 * The Worker suites' test server, on the builds of this run
 * (tests/support/covered-server.ts). Kept apart from that module so its unit
 * tests never load the server.
 */
const REPO = new URL('../..', import.meta.url).pathname;

export function createWorkerServer(...workers: ServedWorker[]): TestServer {
  return coveredServer(workers, {
    create: createTestServer,
    ...buildFolders(REPO, process.env.WORKER_COVERAGE_DIR),
  });
}
