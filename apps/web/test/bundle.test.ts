import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * The game's initial-load budget (#123 AC4; Shyden chose option B on #123,
 * 2026-10-06 23:19 UTC). #154 owns the per-app cap, its report and the
 * comparison with develop, which is where a change's byte delta is shown.
 *
 * - Ceiling: everything the first paint fetches (the HTML and the assets it
 *   loads), gzipped at zlib's default level as an estimate of what Cloudflare
 *   sends, at most 20,800 bytes. A tripwire, not a speed target: #123 set
 *   15,000, about 1.5x the 9,682 it measured; Shyden raised it to 16,000 on
 *   2026-11-17 (#160), when the save notice's strings took the first paint
 *   from 14,924 to 15,164, and to 20,000 on 2026-12-02 (#1195), when svelte
 *   5.59.2 took it from 15,060 to 19,090: Svelte's core DOM code now carries
 *   custom-renderer support every app ships, with no build switch to drop it,
 *   and the first screen is Svelte, so no split moves it out; and to 20,300 on
 *   2026-12-28 (#323 AC9, #144), one raise for the wide-screen text rule
 *   (+25 B) and the Settings button and strings (+267 B, the dialog itself
 *   fetched on first open), from develop's 19,909; and to 20,600 on
 *   2026-12-30 (#130, #1510), one raise for the unfolding panel's 9 tab and
 *   panel words in both languages (20,283 to 20,456) and the failed-download
 *   message and Try again (+106 B, 20,562); and to 20,800 on 2026-12-30
 *   (#144 AC2), for the Settings Motion strings in both languages and the
 *   `data-motion` rules in the theme (20,733 on CI run 52762928648). The
 *   speed target
 *   (spec §12: cold start under 2 s on a mid-range phone) is #154's. A story
 *   that outgrows it raises it deliberately.
 * - Floor: proof the check measured the game. The shell loads at least one
 *   asset, and each one must hold bytes. No exact byte figure: the Svelte
 *   runtime is in the bundle, so every Svelte or Vite update would move it.
 *
 * Read from the build on disk (`npm run test` builds first).
 */

const DIST = new URL(
  '../.cloudflare/output/v1/workers/default/assets/',
  import.meta.url,
);
const CEILING_GZIP_BYTES = 20_800;

const shell = (): string =>
  readFileSync(new URL('play/index.html', DIST), 'utf8');

/** Paths the shell fetches before it can run: module scripts, preloads, styles. */
function initialAssets(page: string): string[] {
  const tags = page.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  return tags.flatMap((tag) => {
    const script = /^<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/.exec(
      tag,
    );
    const link =
      /^<link\b[^>]*\brel="(?:modulepreload|stylesheet)"[^>]*\bhref="([^"]+)"/.exec(
        tag,
      );
    const path = script?.[1] ?? link?.[1];
    return path === undefined ? [] : [path];
  });
}

const read = (path: string): Buffer =>
  readFileSync(new URL(path.replace(/^\//, ''), DIST));

describe('the initial-load budget (#123 AC4)', () => {
  it('measures every asset the shell loads, each holding bytes', () => {
    const assets = initialAssets(shell());
    expect(assets.length).toBeGreaterThan(0);
    const empty = assets.filter((path) => read(path).byteLength === 0);
    expect(empty).toEqual([]);
  });

  it(`the first paint fetches at most ${String(CEILING_GZIP_BYTES)} bytes gzipped`, () => {
    const page = shell();
    const bodies = [Buffer.from(page), ...initialAssets(page).map(read)];
    const gzipped = bodies
      .map((body) => gzipSync(body).byteLength)
      .reduce((sum, size) => sum + size, 0);
    expect(gzipped).toBeLessThanOrEqual(CEILING_GZIP_BYTES);
  });
});
