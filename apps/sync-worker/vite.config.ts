import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

/** `cf build` builds the Worker with Vite and Cloudflare's plugin, which reads cloudflare.config.ts (#1238). */
export default defineConfig(({ mode }) => ({
  publicDir: mode === 'reserve' ? 'reserve/public' : false,
  plugins: [cloudflare()],
  // The Worker suites' coverage is read back through the map (#1093).
  build: { sourcemap: true },
}));
