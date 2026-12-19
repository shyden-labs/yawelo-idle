import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

/** The folder each mode's pages are built to; the rest are dev's. */
const PAGES: Readonly<Record<string, string>> = {
  holding: 'dist-holding',
  'holding-test': 'dist-holding-dev',
  prod: 'dist-prod',
};

/**
 * The site's Workers are built with this (#1238), each in its mode
 * (cloudflare.config.ts). The pages are already built: Astro writes them to
 * their folder, which is copied in whole as the Worker's files. Astro reads
 * its own config, never this one.
 */
export default defineConfig(({ mode }) => ({
  publicDir: PAGES[mode] ?? 'dist',
  plugins: [cloudflare()],
  build: {
    // The Worker suites' coverage is read back through the map (#1093).
    sourcemap: true,
    // Our own notes stay out of what is deployed; licence notices stay in.
    rolldownOptions: { output: { comments: { jsdoc: false } } },
  },
}));
