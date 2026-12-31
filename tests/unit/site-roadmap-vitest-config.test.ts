import {
  createPrivateKey,
  createPublicKey,
  createSign,
  createVerify,
} from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { TestProject } from 'vitest/node';

/**
 * The roadmap tests' Vitest config and global setup (#1476), read as Vitest
 * reads them. Cloudflare's plugin is stood in by a function that keeps the
 * options each project gives it, so the bindings can be read without workerd.
 */
const plugin = vi.hoisted(() => ({
  cloudflareTest: vi.fn((options: unknown) => ({
    name: 'cloudflare',
    options,
  })),
}));
vi.mock('@cloudflare/vitest-plugin', () => plugin);

const { default: config } =
  await import('../../apps/site/vitest.roadmap.config');
const { default: setup } = await import('../../apps/site/vitest.roadmap.setup');
const { FAKE_APP_ID, FAKE_BOARD_ID } =
  await import('../../apps/site/test/github-fake/contract');
const { DOOR_SECRET, WEBHOOK_SECRET } =
  await import('../../apps/site/test/roadmap/world-values');
const { FIXTURE_REPO, FIXTURE_TITLE } =
  await import('../../packages/progress/test/board-fixture');

interface Miniflare {
  assets: { directory: string };
  bindings: Record<string, string>;
  serviceBindings: { GAME: () => Response };
}
type Options = (ctx: { inject: (key: string) => string }) => {
  config: boolean;
  miniflare: Miniflare;
};
interface Project {
  extends: boolean;
  plugins: { options: Options }[];
  test: { name: string; include: string[]; exclude?: string[] };
}

/** The value, or a failure naming what was missing. */
const present = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`no ${what}`);
  return value;
};

// Read through `unknown`: each plugin here is the stand-in above, not Vitest's type.
const projects = present(
  present(config.test, 'test block').projects,
  'projects',
) as unknown as Project[];
const named = (name: string): Project =>
  present(
    projects.find((p) => p.test.name === name),
    `project named ${name}`,
  );
/** The plugin options one project gives, with `inject` answering `key:<name>`. */
const options = (name: string) =>
  present(named(name).plugins[0], `plugin in ${name}`).options({
    inject: (key) => `key:${key}`,
  });

const BOARD_BINDINGS = {
  ROADMAP_APP_ID: FAKE_APP_ID,
  ROADMAP_BOARD_ID: FAKE_BOARD_ID,
  ROADMAP_BOARD_TITLE: FIXTURE_TITLE,
  ROADMAP_REPO: FIXTURE_REPO,
  DOOR_SECRET,
  ROADMAP_WEBHOOK_SECRET: WEBHOOK_SECRET,
};

describe('the roadmap tests Vitest config', () => {
  it('runs the global setup once, with no per-test limits', () => {
    expect(config.test?.globalSetup).toEqual(['./vitest.roadmap.setup.ts']);
    expect(config.test?.testTimeout).toBe(0);
    expect(config.test?.hookTimeout).toBe(0);
  });

  it('splits the no-app-key file into its own project, run nowhere else', () => {
    expect(projects.map((p) => p.test.name)).toEqual([
      'roadmap',
      'roadmap-no-app-key',
    ]);
    expect(named('roadmap').test.include).toEqual([
      'test/roadmap/**/*.test.ts',
    ]);
    expect(named('roadmap').test.exclude).toContain(
      'test/roadmap/no-app-key.test.ts',
    );
    expect(named('roadmap-no-app-key').test.include).toEqual([
      'test/roadmap/no-app-key.test.ts',
    ]);
    expect(projects.every((p) => p.extends)).toBe(true);
  });

  it('gives the roadmap project the fixture board, the secrets and the App key', () => {
    const { config: reads, miniflare } = options('roadmap');
    expect(reads).toBe(true);
    expect(miniflare.assets).toEqual({ directory: './dist' });
    expect(miniflare.bindings).toEqual({
      ...BOARD_BINDINGS,
      ROADMAP_APP_KEY: 'key:appKeyPkcs1',
    });
  });

  it('gives the no-app-key project everything but the App key', () => {
    expect(options('roadmap-no-app-key').miniflare.bindings).toEqual(
      BOARD_BINDINGS,
    );
  });

  it.each(['roadmap', 'roadmap-no-app-key'])(
    'answers %s project game requests with a 502, as no game is under test',
    async (name) => {
      const answer = options(name).miniflare.serviceBindings.GAME();
      expect(answer.status).toBe(502);
      expect(await answer.text()).toBe('game not under test');
    },
  );
  it('names a project the config does not have, rather than reading undefined', () => {
    expect(() => named('no-such-project')).toThrow(
      'no project named no-such-project',
    );
  });
});

describe('the roadmap tests global setup', () => {
  /** Runs the setup against a stand-in project and returns what it provided. */
  const provided = (): Record<string, string> => {
    const values: Record<string, string> = {};
    const project = {
      provide: (key: string, value: string) => {
        values[key] = value;
      },
    } as unknown as TestProject;
    setup(project);
    return values;
  };

  it('provides one fresh key pair, as PKCS#1, PKCS#8 and SPKI', () => {
    const keys = provided();
    expect(Object.keys(keys).sort()).toEqual([
      'appKeyPkcs1',
      'appKeyPkcs8',
      'appKeySpki',
    ]);
    expect(keys.appKeyPkcs1).toMatch(/^-----BEGIN RSA PRIVATE KEY-----\n/);
    expect(keys.appKeyPkcs8).toMatch(/^-----BEGIN PRIVATE KEY-----\n/);
    expect(keys.appKeySpki).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);

    const pkcs1 = createPrivateKey(present(keys.appKeyPkcs1, 'PKCS#1 key'));
    expect(pkcs1.asymmetricKeyType).toBe('rsa');
    expect(pkcs1.asymmetricKeyDetails?.modulusLength).toBe(2048);

    // The PKCS#8 copy is the same key, and the public key is its pair.
    const signed = createSign('SHA256')
      .update('roadmap')
      .sign(present(keys.appKeyPkcs8, 'PKCS#8 key'));
    expect(
      createVerify('SHA256')
        .update('roadmap')
        .verify(present(keys.appKeySpki, 'SPKI key'), signed),
    ).toBe(true);
    expect(createPublicKey(pkcs1).export({ type: 'spki', format: 'pem' })).toBe(
      keys.appKeySpki,
    );
  });

  it('makes a new pair on every run, so no key is ever fixed', () => {
    expect(provided().appKeySpki).not.toBe(provided().appKeySpki);
  });
});
