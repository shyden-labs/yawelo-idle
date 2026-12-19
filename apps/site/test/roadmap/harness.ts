import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import type { TestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { createWorkerServer } from '../../../../tests/support/create-covered-server';
import {
  FIXTURE_REPO,
  FIXTURE_TITLE,
} from '../../../../packages/progress/test/board-fixture';
import {
  FAKE_APP_ID,
  FAKE_BOARD_ID,
  type FakeConfig,
  type Seen,
} from '../github-fake/contract';
import { fakeGitHub } from '../github-fake/fake-github';
import { serveFake } from './github-server';
import { DOOR_SECRET_HEADER } from '../../../door/worker/door';

/**
 * One roadmap test file's world (#341), in wrangler's own harness (#506):
 * the site Worker as wrangler.roadmap-test.jsonc runs it (the real handler and
 * `Roadmap`, its GitHub requests forwarded to a fake GitHub in this process),
 * a stand-in game, and a fresh RSA key pair for the App, so no private key is
 * ever committed. Each file makes its own, so no state crosses files.
 */
export const DOOR_SECRET = 'test-only-door-secret';

/**
 * `init` as the door sends it: the dev origin requires its door (#1078), and
 * the door adds the door secret to every request it passes on, the webhook
 * included. A request made without this one skipped the door.
 */
export function throughDoor<T extends { headers?: unknown }>(
  init: T = {} as T,
): T & { headers: Record<string, string> } {
  return {
    ...init,
    headers: {
      [DOOR_SECRET_HEADER]: DOOR_SECRET,
      ...(init.headers as Record<string, string> | undefined),
    },
  };
}
export const WEBHOOK_SECRET = 'test-webhook-secret';

export type RoadmapWorld = ReturnType<typeof roadmapWorld>;

/** `appKey: false` starts the Worker as a deploy whose key secret never arrived. */
export function roadmapWorld({ appKey = true }: { appKey?: boolean } = {}) {
  const keys = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const pkcs8 = createPrivateKey(keys.privateKey).export({
    type: 'pkcs8',
    format: 'pem',
  });
  const github = fakeGitHub(keys.publicKey);
  let server: TestServer | undefined;
  let served: Awaited<ReturnType<typeof serveFake>> | undefined;

  const control = (path: string, init?: RequestInit) =>
    github(new Request(`https://fake-github.test${path}`, init));

  return {
    /** The server `start` started. */
    get server(): TestServer {
      if (server === undefined) throw new Error('the world is not started');
      return server;
    },
    /** The App key as GitHub hands it out (PKCS#1 PEM), and in PKCS#8. */
    appKey: { pkcs1: keys.privateKey, pkcs8 },
    /** The fake GitHub itself, for tests of worker/github.ts run in Node. */
    github,
    async start(): Promise<void> {
      served = await serveFake(github);
      server = createWorkerServer(
        {
          worker: 'apps/site@roadmap-test',
          envOverrides: {
            ROADMAP_APP_ID: bindings.text(FAKE_APP_ID),
            ROADMAP_BOARD_ID: bindings.text(FAKE_BOARD_ID),
            ROADMAP_BOARD_TITLE: bindings.text(FIXTURE_TITLE),
            ROADMAP_REPO: bindings.text(FIXTURE_REPO),
            TEST_FAKE_GITHUB: bindings.text(served.url),
            DOOR_SECRET: bindings.text(DOOR_SECRET),
            ROADMAP_WEBHOOK_SECRET: bindings.text(WEBHOOK_SECRET),
            ...(appKey && { ROADMAP_APP_KEY: bindings.text(keys.privateKey) }),
          },
        },
        // The real game Worker, the service the GAME binding names (#815).
        { worker: 'apps/web@dev' },
      );
      await server.listen();
    },
    async stop(): Promise<void> {
      await server?.close();
      await served?.close();
    },
    // Arrow properties: test files take these out of the object.
    resetFake: async (): Promise<void> => {
      await control('/reset', { method: 'POST' });
    },
    configureFake: async (config: Partial<FakeConfig>): Promise<void> => {
      await control('/configure', {
        method: 'POST',
        body: JSON.stringify(config),
      });
    },
    seenByFake: async (): Promise<Seen[]> =>
      (await control('/seen')).json<Seen[]>(),
  };
}

/** GitHub's `X-Hub-Signature-256` for `body`, made with the test secret. */
export async function sign(body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(body),
  );
  return `sha256=${[...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
