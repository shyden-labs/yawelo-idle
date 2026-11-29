import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AstroIntegration } from 'astro';

/**
 * The coming-soon page's video play rule, one file in holding/public, the
 * holding and production builds' public folder. Dev's build serves the same
 * coming-soon pages (#1173: dev is never behind live) from its own public
 * folder, so this copies the one file in rather than keeping a second copy.
 */
export const HOLDING_VIDEO = new URL(
  './holding/public/holding-video.js',
  import.meta.url,
).pathname;

/** Copies the play rule into the built site at `dir`. */
export function copyHoldingVideo(dir: string): void {
  copyFileSync(HOLDING_VIDEO, join(dir, 'holding-video.js'));
}

export const holdingVideo = (): AstroIntegration => ({
  name: 'yawelo-idle-holding-video',
  hooks: {
    'astro:build:done': ({ dir }) => {
      copyHoldingVideo(dir.pathname);
    },
  },
});
