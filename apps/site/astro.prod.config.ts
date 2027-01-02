import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';
import { SITE } from './src/i18n.ts';
import { commitStamp, visitCounterStamp } from './commit-stamp.ts';

/**
 * The production site (#425): the coming-soon pages and the live roadmap's two
 * pages, built from prod/ into dist-prod/, which the Worker's prod mode serves
 * (the roadmap pages through its Worker, the rest as assets alone). Its public
 * files are the holding page's (holding/public: headers, robots, the video's
 * play rule).
 *
 * `inlineStylesheets: 'never'` and `assetsInlineLimit: 0` keep every style and
 * file external, so the Content-Security-Policy in holding/public/_headers
 * needs no inline allowance and no `data:` source. `format: 'preserve'` writes
 * `id/404.astro` as `id/404.html`, which Cloudflare finds (see
 * astro.config.ts).
 */
export default defineConfig({
  site: SITE,
  output: 'static',
  srcDir: './prod',
  publicDir: './holding/public',
  outDir: './dist-prod',
  build: { format: 'preserve', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    svelte(),
    commitStamp(process.env['YAWELO_IDLE_COMMIT']),
    visitCounterStamp(process.env['YAWELO_VISIT_COUNTER_TOKEN']),
  ],
  i18n: {
    locales: ['en', 'id'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
});
