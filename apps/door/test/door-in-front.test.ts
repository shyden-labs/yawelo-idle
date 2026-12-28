import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes, type webcrypto } from 'node:crypto';
import { bindings } from 'cf/config';
import { Miniflare } from 'miniflare';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { startBuiltWorker } from '../../../tests/support/built-worker';
import { buildFolders } from '../../../tests/support/worker-builds';
import { DOORS } from '../worker/door';
import { PASS_HEADER, SIGNIN_ORIGIN } from '../worker/dev-pass/door';
import { mintPass, type SigningKey } from '../worker/dev-pass/pass';

/**
 * The real door in front of the real Workers, both in local workerd (#784
 * AC4; Shyden, 2026-11-09: "same as ShyTalk", the door proved on every pull
 * request). The origin requires its door (DOOR_REQUIRED "true") with a fresh
 * random secret, as the deploy gives it after the go-live; the door is given
 * the same secret. The door's outgoing fetch to `<worker>.<ORIGIN_DOMAIN>`
 * is handed to the local origin Worker by name, so nothing leaves the runner.
 * Door hosts come from DOORS, never written out (#784 AC1b).
 */

const REPO = new URL('../../..', import.meta.url).pathname;
const SECRET = randomBytes(32).toString('hex');
const ORIGIN_DOMAIN = 'origins.invalid';
const SYNC_WORKER = 'yawelo-idle-sync-dev';
const SITE_WORKER = 'yawelo-idle-site-dev';

const doorTo = (worker: string): string => {
  const found = [...DOORS].find(([, door]) => door.worker === worker);
  if (found === undefined) throw new Error(`no door reaches ${worker}`);
  return found[0];
};

interface Log {
  readonly level: string;
  readonly message: string;
}
const doorLogs: Log[] = [];

/**
 * The origins, as `cf build` built them (#1238), each required to come
 * through its door, with a fresh secret. The game is beside the site, so the
 * site's GAME service binding resolves as it does in the account.
 */
const DOOR_SECRET = bindings.text(SECRET);
const origins = createWorkerServer(
  {
    worker: 'apps/sync-worker@dev',
    // The key request counts are hashed under (#164 AC2).
    envOverrides: {
      DOOR_SECRET,
      RATE_KEY: bindings.text('harness-rate-key'),
    },
  },
  { worker: 'apps/site@dev', envOverrides: { DOOR_SECRET } },
  { worker: 'apps/web@dev' },
);

let door: Miniflare | undefined;

/**
 * The DEV pass signing key for this run (#1078): the door is given its public
 * half as DEV_PASS_KEYS, as the deploy gives it the sign-in's.
 */
let signing: SigningKey | undefined;
let publicKeys = '';

/** A request through a dev door, carrying a valid DEV pass for that door. */
const throughDoor = async (
  worker: string,
  path: string,
  headers: Record<string, string> = {},
) => {
  if (signing === undefined) throw new Error('no signing key');
  const host = doorTo(worker);
  const pass = await mintPass(
    { aud: host, sub: 'harness@example.com', kind: 'machine' },
    signing,
    Math.floor(Date.now() / 1000),
  );
  return started(door).dispatchFetch(`https://${host}${path}`, {
    headers: { ...headers, [PASS_HEADER]: pass },
  });
};

const started = (worker: Miniflare | undefined): Miniflare => {
  if (worker === undefined) throw new Error('the door did not start');
  return worker;
};

/** The origin the door's outgoing request names, served by its local Worker. */
const toOrigin = (request: {
  url: string;
  method: string;
  headers: Iterable<[string, string]>;
}) => {
  const host = new URL(request.url).hostname;
  const worker = host.endsWith(`.${ORIGIN_DOMAIN}`)
    ? host.slice(0, -`.${ORIGIN_DOMAIN}`.length)
    : '';
  if (![SYNC_WORKER, SITE_WORKER].includes(worker))
    throw new Error(`no local origin for ${host}`);
  return origins.getWorker(worker).fetch(request.url, {
    method: request.method,
    headers: Object.fromEntries(request.headers),
  });
};

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ])) as webcrypto.CryptoKeyPair;
  signing = { kid: 'harness', privateKey: pair.privateKey };
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  publicKeys = JSON.stringify({ harness: jwk.x });
  await origins.listen();
  door = await startBuiltWorker(
    {
      worker: 'apps/door@prod',
      // The deploy's secrets, as test-only values.
      env: {
        ORIGIN_DOMAIN: { type: 'text', value: ORIGIN_DOMAIN },
        DEV_PASS_KEYS: { type: 'text', value: publicKeys },
        DEV_DOOR_SECRET: { type: 'text', value: SECRET },
        TEST_DOOR_SECRET: {
          type: 'text',
          value: randomBytes(32).toString('hex'),
        },
      },
      outbound: toOrigin,
      onLog: (log) => doorLogs.push(log),
    },
    {
      create: (options) => new Miniflare(options),
      ...buildFolders(REPO, process.env['WORKER_COVERAGE_DIR']),
    },
  );
});

afterAll(async () => {
  await door?.dispose();
  await origins.close();
});

describe('the sync Worker behind its door (#784 AC4)', () => {
  it('answers through its door, which adds the secret', async () => {
    const response = await throughDoor(SYNC_WORKER, '/health');
    // Status, body and the door's error logs in one comparison, so a
    // failure shows why the door answered as it did.
    expect({
      status: response.status,
      body: await response.text(),
      doorErrors: doorLogs.filter((log) => log.level === 'error'),
    }).toEqual({
      status: 200,
      body: expect.stringContaining('"ok":true') as unknown,
      doorErrors: [],
    });
  });
});

describe('the DEV pass at the dev doors (#1078 AC1)', () => {
  it('sends a page request with no pass to sign in, reaching no origin', async () => {
    const host = doorTo(SITE_WORKER);
    const response = await started(door).dispatchFetch(`https://${host}/play`, {
      headers: { accept: 'text/html' },
      redirect: 'manual',
    });
    expect({
      status: response.status,
      location: response.headers.get('location'),
    }).toEqual({
      status: 302,
      location: `${SIGNIN_ORIGIN}/pass?for=${host}&back=%2Fplay`,
    });
  });

  it('refuses an API request with no pass, 401', async () => {
    const response = await started(door).dispatchFetch(
      `https://${doorTo(SYNC_WORKER)}/health`,
    );
    expect(response.status).toBe(401);
  });

  it('refuses a pass made for another dev door, 401', async () => {
    if (signing === undefined) throw new Error('no signing key');
    const pass = await mintPass(
      { aud: doorTo(SITE_WORKER), sub: 'harness@example.com', kind: 'machine' },
      signing,
      Math.floor(Date.now() / 1000),
    );
    const response = await started(door).dispatchFetch(
      `https://${doorTo(SYNC_WORKER)}/health`,
      { headers: { [PASS_HEADER]: pass } },
    );
    expect(response.status).toBe(401);
  });
});
