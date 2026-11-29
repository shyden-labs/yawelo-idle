/**
 * The site Worker, the front door (website spec §7.2): behind its door, which
 * is the dev site's only gate (#1078 AC3), every page off production is
 * marked noindex, then `/play` and `/play/*`
 * go to the game Worker through the GAME service binding, `/api/roadmap*` to
 * the `Roadmap` Durable Object (#341), `/api/private/*` to the private API
 * docs on dev alone (#589), and everything else to the site's own
 * prerendered pages, the site being built, through the door and at this
 * Worker's own address alike (Shyden, 2026-11-28, #1078). A visit reads the board once the last read is 10 minutes old (#1074).
 *
 * `ROADMAP_WEBHOOK_SECRET` and `ROADMAP_APP_KEY` are Worker secrets, uploaded
 * by the deploy from the `dev` environment's secrets (#357, #341); a missing
 * webhook secret refuses every delivery. `DOOR_SECRET` (#784) is uploaded with them.
 *
 * Behind its door (#784 AC4), a request without this environment's door
 * secret is refused before anything else, the webhook path included
 * (apps/door/worker/origin.ts).
 */
import { markWebRequest } from '@yawelo-idle/lockdown';
import { refusal, workerEqual } from '../../door/worker/origin';
import {
  HOOK_PATH,
  isGamePath,
  isRoadmapPath,
  isPrivatePath,
  PRIVATE_PATHS,
  servesPrivate,
} from './routes';
import { api, hook, noStore, roadmap, type SiteEnv } from './roadmap-routes';
import { isSupportPath, serveSupport } from './support';
import { carryBoard } from './carry';
import privateSpec from '../api/private.openapi.json';

export { Roadmap } from './roadmap';

/**
 * `/api/private/*` (#589): a bare 404 on the public host, whatever the
 * method; on dev, through the door, the spec from the Worker and the
 * docs page from the prerendered pages.
 */
async function privateDocs(request: Request, env: SiteEnv): Promise<Response> {
  const { hostname, pathname } = new URL(request.url);
  if (!servesPrivate(hostname)) return new Response(null, { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (pathname === PRIVATE_PATHS.spec) return noStore(privateSpec);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const refused = await refusal(request, env, workerEqual);
    if (refused !== undefined) return refused;
    const { pathname } = new URL(request.url);
    if (pathname === HOOK_PATH) return hook(request, env, ctx);
    return markWebRequest(request, (allowed) => {
      const { pathname: path } = new URL(allowed.url);
      if (isGamePath(path)) return env.GAME.fetch(allowed);
      if (isRoadmapPath(path)) return api(allowed, env);
      if (isPrivatePath(path)) return privateDocs(allowed, env);
      if (isSupportPath(path))
        return serveSupport(allowed, env.ASSETS, env.SHYDESK_HOST);
      // The site being built, through the door and at this Worker's own
      // address alike (Shyden, 2026-11-28, #1078).
      return env.ASSETS.fetch(allowed).then((page) =>
        carryBoard(path, page, () => roadmap(env).snapshot()),
      );
    });
  },
} satisfies ExportedHandler<SiteEnv>;
