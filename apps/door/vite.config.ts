import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

/** `cf build` builds the door with Vite and Cloudflare's plugin, which reads cloudflare.config.ts (#1238). */
export default defineConfig({
  plugins: [cloudflare()],
  // The door suite's coverage is read back through the map (#1093).
  build: { sourcemap: true },
});
