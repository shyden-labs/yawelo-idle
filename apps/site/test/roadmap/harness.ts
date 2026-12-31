import { env, exports } from 'cloudflare:workers';
import { inject } from 'vitest';
import { type FakeConfig, type Seen } from '../github-fake/contract';
import { fakeGitHub } from '../github-fake/fake-github';
import { useFakeGitHub } from '../roadmap-worker/test-worker';
import { DOOR_SECRET_HEADER } from '../../../door/worker/door';
import { DOOR_SECRET, WEBHOOK_SECRET } from './world-values';

/**
 * One roadmap test file's world (#341), under Cloudflare's Vitest plugin
 * (#1476): the site Worker as its roadmap-test mode runs it (the real handler
 * and `Roadmap`), in this file's isolate, its GitHub requests sent to a fake
 * GitHub here, and the App key pair the global setup made in Node, so no
 * private key is ever committed. Each file runs in its own isolate, so no
 * state crosses files. The Worker's bindings are the vitest project's
 * (vitest.roadmap.config.ts).
 */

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

export type RoadmapWorld = ReturnType<typeof roadmapWorld>;

/** The site Worker's default export: Cloudflare's plugin binds the project's main module. */
function defaultExport(): NonNullable<typeof exports.default> {
  if (exports.default === undefined)
    throw new Error('the roadmap project names no main Worker');
  return exports.default;
}

/** The site Worker's `fetch`, called in this isolate as a request would reach it. */
const site = {
  fetch: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    defaultExport().fetch(input, init),
};

/**
 * `appKey: false` is a deploy whose key secret never arrived: that file runs
 * in the vitest project whose Worker has no ROADMAP_APP_KEY, which this checks.
 */
export function roadmapWorld({ appKey = true }: { appKey?: boolean } = {}) {
  const pkcs1 = inject('appKeyPkcs1');
  const github = fakeGitHub(inject('appKeySpki'));

  const control = (path: string, init?: RequestInit) =>
    github(new Request(`https://fake-github.test${path}`, init));

  return {
    /** The site Worker, reached as a request reaches it. */
    server: site,
    /** The App key as GitHub hands it out (PKCS#1 PEM), and in PKCS#8. */
    appKey: { pkcs1, pkcs8: inject('appKeyPkcs8') },
    /** The fake GitHub itself, for tests of worker/github.ts. */
    github,
    start(): Promise<void> {
      const bound = (env as { ROADMAP_APP_KEY?: string }).ROADMAP_APP_KEY;
      if (appKey && bound !== pkcs1)
        throw new Error('the Worker is not bound to the provided App key');
      if (!appKey && bound !== undefined)
        throw new Error(
          'an appKey: false world runs in the project without ROADMAP_APP_KEY',
        );
      useFakeGitHub(github);
      return Promise.resolve();
    },
    stop(): Promise<void> {
      useFakeGitHub(undefined);
      return Promise.resolve();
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
