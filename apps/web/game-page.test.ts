import { describe, expect, it, vi } from 'vitest';
import type { InlineConfig } from 'vite';
import { gamePage } from './game-page';

const build = vi.hoisted(() =>
  vi.fn<(config: InlineConfig) => Promise<void>>(),
);
vi.mock('vite', async (original) => ({
  ...(await original<typeof import('vite')>()),
  build,
}));

const SHA = 'd547bd669678987eb85b5807d1a26ea55eaeb987';

interface Hooks {
  applyToEnvironment: (environment: { name: string }) => boolean;
  closeBundle: (this: unknown) => Promise<void>;
}
const hooks = (commit: string | undefined): Hooks =>
  gamePage(commit) as unknown as Hooks;

/** What closeBundle sees in the client environment of a dev build. */
const client = {
  environment: {
    config: {
      mode: 'dev',
      root: '/repo/apps/web',
      build: {
        outDir: '/repo/apps/web/.cloudflare/output/v1/workers/default/assets',
      },
    },
  },
};

const builtWith = async (commit: string | undefined): Promise<InlineConfig> => {
  build.mockClear();
  await hooks(commit).closeBundle.call(client);
  expect(build).toHaveBeenCalledTimes(1);
  const [config] = build.mock.calls[0] ?? [];
  if (config === undefined) throw new Error('build was called with no config');
  return config;
};

describe('gamePage (#127)', () => {
  it('runs only in a build', () => {
    expect(gamePage(SHA).apply).toBe('build');
  });

  it.each([
    ['client', true],
    ['ssr', false],
    ['game', false],
  ])('in the %s environment: %s', (name, runs) => {
    expect(hooks(SHA).applyToEnvironment({ name })).toBe(runs);
  });

  it('builds only the game page, into the client build’s assets, keeping what is there', async () => {
    const config = await builtWith(SHA);
    expect(config.configFile).toBe(false);
    expect(config.root).toBe('/repo/apps/web');
    expect(config.mode).toBe('dev');
    expect(config.build).toEqual({
      outDir: '/repo/apps/web/.cloudflare/output/v1/workers/default/assets',
      emptyOutDir: false,
      sourcemap: false,
      assetsDir: 'play/assets',
      rolldownOptions: { input: 'play/game/index.html' },
    });
  });

  it('compiles Svelte and stamps the page with the commit it was given', async () => {
    const config = await builtWith(SHA);
    const plugins = (config.plugins ?? []).flat() as {
      name?: string;
      transformIndexHtml?: (html: string) => string;
    }[];
    expect(
      plugins.some((plugin) => plugin.name?.startsWith('vite-plugin-svelte')),
    ).toBe(true);
    const stamp = plugins.find(
      (plugin) => plugin.name === 'yawelo-idle-commit-stamp',
    );
    expect(
      stamp?.transformIndexHtml?.('<meta content="%YAWELO_IDLE_COMMIT%" />'),
    ).toBe(`<meta content="${SHA}" />`);
  });
});
