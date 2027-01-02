import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { SITE } from './src/i18n.ts';
import { commitStamp, visitCounterStamp } from './commit-stamp.ts';
import { holdingVideo } from './holding-video.ts';

/**
 * The coming-soon site (website spec §7, W10): prerendered pages in English
 * at `/…` and Indonesian at `/id/…`, served by worker/index.ts.
 *
 * `build.format: 'preserve'` writes `roadmap.astro` as `roadmap.html` and
 * `id/404.astro` as `id/404.html`. Cloudflare serves the first at `/roadmap`
 * with no redirect, and answers an unknown `/id/…` path with the nearest
 * 404.html, the Indonesian one (both measured in the asset router, #332).
 * The default `directory` format writes `id/404/index.html`, which nothing
 * finds.
 */
export default defineConfig({
  site: SITE,
  output: 'static',
  // The full site's own files live under /_site/, apart from the holding
  // page's /_astro/ (#860); nothing is inlined, so the support pages' policy
  // needs no hash.
  build: { format: 'preserve', assets: '_site', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    svelte(),
    commitStamp(process.env['YAWELO_IDLE_COMMIT']),
    visitCounterStamp(process.env['YAWELO_VISIT_COUNTER_TOKEN']),
    holdingVideo(),
  ],
  i18n: {
    locales: ['en', 'id'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
});
