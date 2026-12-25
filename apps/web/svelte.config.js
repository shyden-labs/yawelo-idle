import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// Styles here are plain CSS. Preprocessing them would load the game's
// vite.config.ts, whose Worker takes only its own modes (as in apps/site).
export default {
  preprocess: vitePreprocess({ style: false }),
};
