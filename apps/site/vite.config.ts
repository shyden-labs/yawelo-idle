import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

/**
 * `cf build` builds the site Worker with this (#1238). The pages are already
 * built: `astro build` writes them to dist/, which is copied in whole as the
 * Worker's files. Astro reads its own config, never this one.
 */
export default defineConfig({
  publicDir: 'dist',
  plugins: [cloudflare()],
  // The Worker suites' coverage is read back through the map (#1093).
  build: { sourcemap: true },
});
