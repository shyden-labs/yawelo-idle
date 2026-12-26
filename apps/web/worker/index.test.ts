import { describe, expect, it, vi } from 'vitest';
import worker from './index';

/**
 * The game Worker's routing, with its files stood in (#127). The unfinished
 * game is served at /play/game/ only where GAME_PREVIEW is "on": DEV
 * (Shyden, 2026-12-26, question 13), switched off in TEST and PROD, where
 * /play/ stays the coming-soon page (a release toggle per environment).
 * The built Worker behind Cloudflare's asset router is tested in
 * apps/web/test/game.test.ts.
 */
const HOST = 'https://dev.yaweloidle.com';

/** Files at `paths` answer 200 with their own path; anything else is 404. */
function assets(paths: readonly string[]) {
  return {
    fetch: vi.fn((request: Request) => {
      const { pathname } = new URL(request.url);
      return Promise.resolve(
        paths.includes(pathname)
          ? new Response(pathname, { status: 200 })
          : new Response('none', { status: 404 }),
      );
    }),
  };
}

function call(
  path: string,
  files: ReturnType<typeof assets>,
  preview?: string,
) {
  const env = { ASSETS: files, GAME_PREVIEW: preview } as unknown as Env;
  return worker.fetch(new Request(`${HOST}${path}`), env);
}

describe('the game at /play/game/ (#127, DEV only)', () => {
  it('serves the game page where the preview is on', async () => {
    const files = assets(['/play/game/']);
    const response = await call('/play/game/', files, 'on');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('/play/game/');
  });

  it("serves the game's page for a client route under /play/game/", async () => {
    const files = assets(['/play/', '/play/game/']);
    const response = await call('/play/game/settings', files, 'on');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('/play/game/');
  });

  it('serves a built file of the game as it is', async () => {
    const files = assets(['/play/game/', '/play/assets/game.js']);
    const response = await call('/play/assets/game.js', files, 'on');
    expect(await response.text()).toBe('/play/assets/game.js');
  });

  it.each([undefined, 'off', 'On', ''])(
    'is not found where the preview is %j',
    async (preview) => {
      const files = assets(['/play/', '/play/game/']);
      const response = await call('/play/game/', files, preview);
      expect(response.status).toBe(404);
      expect(files.fetch).not.toHaveBeenCalled();
    },
  );

  it('is not found under /play/game/ where the preview is off', async () => {
    const files = assets(['/play/', '/play/game/']);
    const response = await call('/play/game/settings', files);
    expect(response.status).toBe(404);
    expect(files.fetch).not.toHaveBeenCalled();
  });

  it('is not found at /play/game, its redirect, where the preview is off', async () => {
    const files = assets(['/play/']);
    const response = await call('/play/game', files);
    expect(response.status).toBe(404);
  });

  it('keeps the coming-soon page for a client route under /play/ elsewhere', async () => {
    const files = assets(['/play/', '/play/game/']);
    const response = await call('/play/gameplay', files, 'on');
    expect(await response.text()).toBe('/play/');
  });

  it('carries the Content Security Policy on the game page', async () => {
    const files = assets(['/play/game/']);
    const response = await call('/play/game/', files, 'on');
    expect(response.headers.get('Content-Security-Policy')).not.toBeNull();
  });
});
