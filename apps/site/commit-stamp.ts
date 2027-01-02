import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AstroIntegration } from 'astro';
import { stampCommit } from '@yawelo-idle/web/commit-stamp';
import { stampVisitCounterToken } from '@yawelo-idle/platform/visit-counter';

/**
 * Stamps the commit a build came from into every built page, so the dev
 * deploy's verify job can read it back off the live site (the game does the
 * same to its index.html). `stampCommit` refuses a page that does not carry
 * the placeholder exactly once, and a value that is not a full SHA.
 */
export function stampPages(dir: string, commit: string | undefined): string[] {
  return eachPage(dir, (html) => stampCommit(html, commit));
}

/** Rewrites every built page in `dir` with `stamp`, naming a page it refuses. */
function eachPage(dir: string, stamp: (html: string) => string): string[] {
  const pages = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.html'))
    .sort();
  for (const page of pages) {
    const path = join(dir, page);
    try {
      writeFileSync(path, stamp(readFileSync(path, 'utf8')));
    } catch (error) {
      throw new Error(`${page}: ${(error as Error).message}`, { cause: error });
    }
  }
  return pages;
}

export const commitStamp = (commit: string | undefined): AstroIntegration => ({
  name: 'yawelo-idle-commit-stamp',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      const pages = stampPages(dir.pathname, commit);
      logger.info(`stamped ${String(pages.length)} pages`);
    },
  },
});

/**
 * Stamps the build's Cloudflare Web Analytics site token into every page
 * (#1567), which each page reads to add the beacon itself. A build with no
 * token leaves every page dark.
 */
export const visitCounterStamp = (
  token: string | undefined,
): AstroIntegration => ({
  name: 'yawelo-idle-visit-counter-stamp',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      const pages = eachPage(dir.pathname, (html) =>
        stampVisitCounterToken(html, token),
      );
      logger.info(
        `visit counter ${token ? 'on' : 'off'} in ${String(pages.length)} pages`,
      );
    },
  },
});
