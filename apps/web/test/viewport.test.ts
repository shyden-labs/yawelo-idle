import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The game's viewport tag (#323 AC3). `viewport-fit=cover` lets the page draw
 * under a phone's notch and home indicator, so the safe-area insets (#323
 * AC11) have something to pad. Zoom is never blocked: WCAG 2.2 SC 1.4.4
 * (resize text) forbids `maximum-scale`, `minimum-scale` and
 * `user-scalable=no`.
 *
 * Read from the build on disk (`npm run test` builds first), with HTML
 * comments removed so a commented-out tag can neither pass nor fail it.
 */

const DIST = new URL(
  '../.cloudflare/output/v1/workers/default/assets/',
  import.meta.url,
);

const PAGES = ['play/index.html', 'play/game/index.html'];

const viewport = (page: string): string => {
  const html = readFileSync(new URL(page, DIST), 'utf8').replace(
    /<!--[\s\S]*?-->/g,
    '',
  );
  const tags = html.match(/<meta\b[^>]*\bname="viewport"[^>]*>/g) ?? [];
  expect(tags).toHaveLength(1);
  const content = /\bcontent="([^"]*)"/.exec(tags[0] ?? '')?.[1];
  if (content === undefined)
    throw new Error(`${page}: viewport has no content`);
  return content;
};

describe.each(PAGES)('the viewport of %s (#323 AC3)', (page) => {
  it('fits the device and covers its safe areas', () => {
    expect(
      viewport(page)
        .split(',')
        .map((part) => part.trim()),
    ).toEqual(['width=device-width', 'initial-scale=1', 'viewport-fit=cover']);
  });

  it('never blocks zoom', () => {
    expect(viewport(page)).not.toMatch(
      /maximum-scale|minimum-scale|user-scalable/,
    );
  });
});
