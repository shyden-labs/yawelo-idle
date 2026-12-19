import { vitePreprocess } from '@astrojs/svelte';

// Styles here are plain CSS. Preprocessing them would load vite.config.ts,
// which builds the Worker alone and takes only the Worker's modes.
export default {
  preprocess: vitePreprocess({ style: false }),
};
