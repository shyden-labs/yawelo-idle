/**
 * The production site Worker (#425) at yaweloidle.com. Production runs it
 * only on the roadmap pages, `/api/*` and the webhook (`run_worker_first` in
 * apps/site/prod/wrangler.jsonc); every other path is a static file of the
 * coming-soon site that never reaches it. So it serves the live roadmap
 * alone: no door (production is public, #425 AC3), no game, no support form.
 *
 * The private paths, the roadmap's health (#846) and the API docs (#589),
 * answer a bare 404 whatever the method: production never serves them.
 *
 * `ROADMAP_WEBHOOK_SECRET` and `ROADMAP_APP_KEY` are Worker secrets, set
 * from the `production` environment (#759 AC3); a missing webhook secret
 * refuses every delivery.
 */
import { markWebRequest } from '@yawelo-idle/lockdown';
import { HOOK_PATH, isPrivatePath, isRoadmapPath } from './routes';
import { api, hook, roadmap, type SiteEnv } from './roadmap-routes';
import { carryBoard } from './carry';
import { withPageHeaders } from './page-headers';

export { Roadmap } from './roadmap';

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === HOOK_PATH) return hook(request, env, ctx);
    return markWebRequest(request, (allowed) => {
      const { pathname: path } = new URL(allowed.url);
      if (isRoadmapPath(path)) return api(allowed, env);
      if (isPrivatePath(path))
        return Promise.resolve(new Response(null, { status: 404 }));
      return env.ASSETS.fetch(allowed)
        .then((page) => carryBoard(path, page, () => roadmap(env).snapshot()))
        .then((page) => withPageHeaders(path, page));
    });
  },
} satisfies ExportedHandler<SiteEnv>;
