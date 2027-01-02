import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { inlineTags, startTags } from '../../../tests/inline-tags';

/**
 * The dev game Worker, as `cf build` built it, served by Cloudflare's
 * test server (#1238). Requests go through the server, so
 * Cloudflare's asset router decides whether the Worker's script runs at all:
 * it runs only for a path with no file.
 *
 * In production the game is reached only through the site Worker's GAME
 * binding, after the dev gate (apps/site/test/site.test.ts proves the
 * forwarding; scripts/verify-dev.ts proves the two together on dev). Here
 * it runs alone, because local workerd serves static assets for the harness's
 * primary Worker only (measured on #332).
 */
const HOST = 'https://yawelo-idle-site-dev.yawelo-idle-non-prod.workers.dev';

const server = createWorkerServer({ worker: 'apps/web@dev' });

const get = (path: string) =>
  server.fetch(`${HOST}${path}`, { redirect: 'manual' });

beforeAll(async () => {
  await server.listen();
});

afterAll(async () => {
  await server.close();
});

/**
 * The script the built shell loads. Found once and shared, but inside the
 * tests that need it, so a broken build fails each test on its own instead
 * of skipping them all.
 */
let script: Promise<string> | undefined;
function builtScript(): Promise<string> {
  script ??= (async () => {
    const html = await (await get('/play/')).text();
    return (
      /<script[^>]+src="(\/play\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? ''
    );
  })();
  return script;
}

/**
 * Every script `page` loads: its entry and each chunk it preloads. Two pages
 * share the UI catalogue (#127), so the build may put the copy in a chunk of
 * their own rather than in either entry.
 */
async function pageCode(page: string): Promise<string> {
  const html = await (await get(page)).text();
  const paths = [
    ...html.matchAll(
      /<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="(\/play\/assets\/[^"]+\.js)"/g,
    ),
  ].map((match) => match[1] ?? '');
  const bodies = await Promise.all(
    paths.map(async (path) => (await get(path)).text()),
  );
  return bodies.join('\n');
}

describe('the game Worker, under /play/ (#332 AC4)', () => {
  it('serves the game shell at /play/, stamped with its commit', async () => {
    const response = await get('/play/');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'text/html; charset=utf-8',
    );
    expect(await response.text()).toContain('<meta name="yawelo-idle-commit"');
  });

  it('loads its script from /play/assets/ as JavaScript', async () => {
    const path = await builtScript();
    expect(path).toMatch(/^\/play\/assets\/.+\.js$/);
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'text/javascript; charset=utf-8',
    );
  });

  it('redirects /play to /play/', async () => {
    const response = await get('/play');
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe('/play/');
  });

  it('serves the shell for a client route under /play/', async () => {
    const shell = await (await get('/play/')).text();
    const response = await get('/play/a/client/route');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(shell);
  });

  it.each([
    '/',
    '/index.html',
    '/robots.txt',
    '/assets/index.js',
    '/playground',
  ])('has nothing outside /play/: %s is not found', async (path) => {
    const response = await get(path);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not found');
  });

  // The shell builds its links from the UI catalogue (#104), so the bundle
  // holds each string and path, not finished `href` markup; the rendered
  // links are checked in packages/ui/test/Shell.test.ts.
  it.each([
    ['English', 'Coming soon.', 'Follow the roadmap', 'join the launch list'],
    [
      'Indonesian',
      'Segera hadir.',
      'Ikuti peta jalan',
      'bergabung dengan daftar peluncuran',
    ],
  ])(
    'carries the %s shell copy (#332 AC6)',
    async (_name, comingSoon, roadmap, launchList) => {
      const body = await pageCode('/play/');
      expect([
        body.includes(comingSoon),
        body.includes(roadmap),
        body.includes(launchList),
      ]).toEqual([true, true, true]);
    },
  );

  it.each(['/roadmap', '/#launch-list', '/id'])(
    'carries the link path %s as a string (#332 AC6)',
    async (path) => {
      const body = await pageCode('/play/');
      expect(body).toMatch(new RegExp(`["'\`]${path}["'\`]`));
    },
  );
});

/**
 * The first policy (#123 AC5); #153 owns the full one and the other headers.
 * Pinned as a literal: a value read from the Worker would move with it.
 * Its one script from elsewhere is Cloudflare Web Analytics' beacon (#451):
 * the versioned URL the edge injects, and the manual snippet's exact URL the
 * page adds itself (#1567), which reports to cloudflareinsights.com.
 */
const POLICY =
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

describe('the game Worker sets a Content Security Policy (#123 AC5)', () => {
  it.each([
    ['the shell', '/play/'],
    ['a client route', '/play/a/client/route'],
    ['the redirect from /play', '/play'],
    ['a path outside /play/', '/'],
  ])('on %s', async (_name, path) => {
    const response = await get(path);
    expect(response.headers.get('Content-Security-Policy')).toBe(POLICY);
  });

  it('on the script the shell loads, a file the asset router serves', async () => {
    const response = await get(await builtScript());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Security-Policy')).toBe(POLICY);
  });

  it('the shell needs nothing inline: every script has a src, no style element or attribute, no handler', async () => {
    const html = await (await get('/play/')).text();
    const tags = startTags(html);
    const inline = inlineTags(tags);
    expect(inline).toEqual([]);
  });
});

/**
 * The unfinished game at /play/game/ (#127), served where GAME_PREVIEW is
 * "on", as the dev build sets it (Shyden, 2026-12-26, question 13). Off, the
 * Worker refuses it: apps/web/worker/index.test.ts.
 */
let gameScript: Promise<string> | undefined;
function builtGameScript(): Promise<string> {
  gameScript ??= (async () => {
    const html = await (await get('/play/game/')).text();
    return (
      /<script[^>]+src="(\/play\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? ''
    );
  })();
  return gameScript;
}

describe('the game page at /play/game/ on the dev build (#127)', () => {
  it('serves its own page, stamped with its commit, loading its own script', async () => {
    const response = await get('/play/game/');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'text/html; charset=utf-8',
    );
    expect(await response.text()).toContain('<meta name="yawelo-idle-commit"');
    const path = await builtGameScript();
    expect(path).toMatch(/^\/play\/assets\/.+\.js$/);
    expect(path).not.toBe(await builtScript());
    expect((await get(path)).status).toBe(200);
  });

  it('serves the game page for a client route under /play/game/', async () => {
    const page = await (await get('/play/game/')).text();
    const response = await get('/play/game/settings');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(page);
  });

  it('redirects /play/game to /play/game/', async () => {
    const response = await get('/play/game');
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe('/play/game/');
  });

  it.each([
    ['English', 'What do you want to learn?', 'Start playing'],
    ['Indonesian', 'Apa yang ingin Anda pelajari?', 'Mulai bermain'],
  ])('carries the %s first-launch copy', async (_name, question, button) => {
    const body = await pageCode('/play/game/');
    expect([body.includes(question), body.includes(button)]).toEqual([
      true,
      true,
    ]);
  });

  it('sets the policy and needs nothing inline', async () => {
    const response = await get('/play/game/');
    expect(response.headers.get('Content-Security-Policy')).toBe(POLICY);
    expect(inlineTags(startTags(await response.text()))).toEqual([]);
  });
});
