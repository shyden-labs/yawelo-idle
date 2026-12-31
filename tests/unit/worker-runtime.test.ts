import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The Worker tests run on the same runtime that deploys.
 *
 * Every Worker suite drives Cloudflare's own test tools, which start the
 * workerd that its deploy tools depend on, so a passing test means the
 * deployed Worker behaves the same. That holds while the lock has one
 * miniflare and one workerd, and while nothing but Cloudflare's tools, and the
 * door suite that starts miniflare itself, brings the runtime in. A test tool
 * that pins its own (as @cloudflare/vitest-pool-workers did, until #506) adds
 * a second runtime the tests run on while `cf deploy` ships for another.
 */

type Dependencies = Record<string, string>;

interface LockEntry {
  version?: string;
  dependencies?: Dependencies;
  devDependencies?: Dependencies;
  peerDependencies?: Dependencies;
  optionalDependencies?: Dependencies;
}

interface PackageLock {
  packages: Record<string, LockEntry>;
}

const readLock = (): PackageLock =>
  JSON.parse(readFileSync('package-lock.json', 'utf8')) as PackageLock;

/** The package that starts the Workers runtime. */
const RUNTIME = 'miniflare';

/**
 * Every lock path whose entry names miniflare in any kind of
 * dependency, in lock order.
 */
const runtimeConsumers = (lock: PackageLock): string[] =>
  Object.entries(lock.packages)
    .filter(([, entry]) =>
      [
        entry.dependencies,
        entry.devDependencies,
        entry.peerDependencies,
        entry.optionalDependencies,
      ].some((declared) => RUNTIME in (declared ?? {})),
    )
    .map(([path]) => path);

/**
 * Cloudflare's own tools (cf, its Vite plugin and type generator, and the test
 * server that runs what it built, #1238, and its Vitest plugin, which runs
 * the roadmap tests inside workerd, #1476), and the door, whose suite starts
 * miniflare itself (tests/support/built-worker.ts) in a range that takes the
 * version those tools name.
 */
const CLOUDFLARE_TOOLS = [
  'apps/door',
  'node_modules/@cloudflare/runtime-types',
  'node_modules/@cloudflare/test-server',
  'node_modules/@cloudflare/vite-plugin',
  'node_modules/@cloudflare/vitest-plugin',
  'node_modules/cf',
];

const versionsOf = (name: string) => {
  const lock = readLock();
  const suffix = `node_modules/${name}`;
  return [
    ...new Set(
      Object.entries(lock.packages)
        .filter(([path]) => path === suffix || path.endsWith(`/${suffix}`))
        .map(([, entry]) => entry.version ?? '(none)'),
    ),
  ];
};

describe('one Workers runtime in the lock', () => {
  it.each(['miniflare', 'workerd'])('exactly one version of %s', (name) => {
    expect(versionsOf(name)).toHaveLength(1);
  });

  it('the runtime enters the lock only through Cloudflare’s own tools (#506, #1238)', () => {
    const consumers = runtimeConsumers(readLock());
    expect(
      consumers.filter((path) => !CLOUDFLARE_TOOLS.includes(path)),
      'a package bringing its own Workers runtime: Worker tests on it would ' +
        'not run on the workerd that deploys',
    ).toEqual([]);
  });
});

describe('runtimeConsumers reads every kind of dependency (#506)', () => {
  it.each([
    ['dependencies', 'miniflare'],
    ['devDependencies', 'miniflare'],
    ['peerDependencies', 'miniflare'],
    ['optionalDependencies', 'miniflare'],
  ])('finds an entry naming the runtime in %s (%s)', (kind, name) => {
    const lock: PackageLock = {
      packages: {
        'node_modules/unrelated': { dependencies: { vitest: '^4.1.0' } },
        'node_modules/brings-a-runtime': { [kind]: { [name]: '*' } },
      },
    };
    expect(runtimeConsumers(lock)).toEqual(['node_modules/brings-a-runtime']);
  });
});

/**
 * GHSA-wq5f-xc86-pv6w (#444): sharp below 0.35.5 carries a librsvg flaw.
 * astro (`^0.35.4`) and miniflare (exactly `0.35.4`) both pull it in, so the
 * root `overrides` lifts it. When both depend on 0.35.5 or later themselves,
 * remove the override in the Dependabot PR that lifts them, and this test
 * with it.
 */
const PATCHED_SHARP = [0, 35, 5];

const sharpOverride = (): string | undefined =>
  (
    JSON.parse(readFileSync('package.json', 'utf8')) as {
      overrides?: Record<string, unknown>;
    }
  ).overrides?.sharp as string | undefined;

const atLeastPatched = (version: string): boolean => {
  const parts = version.split('.').map(Number);
  for (const [i, want] of PATCHED_SHARP.entries()) {
    const have = parts[i] ?? 0;
    if (have !== want) return have > want;
  }
  return true;
};

describe('sharp is patched (GHSA-wq5f-xc86-pv6w, #444)', () => {
  it('the root overrides sharp to 0.35.5 or later', () => {
    const override = sharpOverride() ?? '(no override)';
    expect(atLeastPatched(override), override).toBe(true);
  });

  it('every sharp in the lock is the overridden version', () => {
    expect(versionsOf('sharp')).toEqual([sharpOverride()]);
  });
});
