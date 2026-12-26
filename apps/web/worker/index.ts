/**
 * The game Worker, served under `/play/` (website spec §7.2). It has no
 * address of its own (`workers_dev: false`, no route): the site Worker
 * forwards `/play/*` through a service binding after its dev gate, so this
 * one needs no gate.
 *
 * It runs before the asset router (`runWorkerFirst`, #123), because a
 * Content Security Policy must reach the files too, and Cloudflare serves a
 * matching file without running the script otherwise. That costs CPU only:
 * a call over a service binding carries no request fee of its own.
 *
 * So the script now does what the router did for it (measured, #123):
 * `/play` and `/play/*` go to the assets, which still redirect `/play` to
 * `/play/` and `/play/index.html` to `/play/`; a path under `/play/` with no
 * file gets the game's shell, as a single-page app needs; anything else is
 * not found. (`not_found_handling: "single-page-application"` would serve the
 * ROOT index.html, which the game, built into dist/play, does not have;
 * measured in the asset router, #332.)
 */
import { CONTENT_SECURITY_POLICY } from './policy';

const BASE = '/play/';

/**
 * The unfinished game (#127), served only where `GAME_PREVIEW` is "on": the
 * dev build sets it (Shyden, 2026-12-26: DEV at /play/game/), and TEST and
 * PROD leave it off, so there /play/game/ is not found and /play/ stays the
 * coming-soon page. A release toggle per environment.
 */
const GAME = '/play/game/';

function isGame(pathname: string): boolean {
  return pathname === '/play/game' || pathname.startsWith(GAME);
}

function withPolicy(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== '/play' && !url.pathname.startsWith(BASE))
    return new Response('Not found', { status: 404 });
  const game = isGame(url.pathname);
  // Typed from the dev config, where it is always "on"; a build for TEST or
  // PROD leaves it out, so it is read as any string or none.
  const preview: string | undefined = env.GAME_PREVIEW;
  if (game && preview !== 'on')
    return new Response('Not found', { status: 404 });
  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 404 || url.pathname === '/play') return asset;
  const page = game ? GAME : BASE;
  return env.ASSETS.fetch(new Request(new URL(page, url), request));
}

export default {
  async fetch(request, env): Promise<Response> {
    return withPolicy(await route(request, env));
  },
} satisfies ExportedHandler<Env>;
