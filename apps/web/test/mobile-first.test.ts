import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Mobile-first CSS (#323 AC2). The base styles are the phone layout, and a
 * wider layout comes only from a `min-width` query, so a phone never depends
 * on a rule that undoes a desktop one. A query that narrows by width
 * (`max-width`, `max-device-width` or a range such as `width < 600px`) is
 * refused by name.
 *
 * Read from the built CSS on disk (`npm run test` builds first), with CSS
 * comments removed so a commented-out query can neither pass nor fail it.
 */

const DIST = new URL(
  '../.cloudflare/output/v1/workers/default/assets/play/',
  import.meta.url,
);

const stylesheets = (): string[] =>
  readdirSync(DIST, { recursive: true, encoding: 'utf8' }).filter((path) =>
    path.endsWith('.css'),
  );

const NARROWS_BY_WIDTH =
  /max-(?:device-)?width|\bwidth\s*<|>\s*=?\s*width\b|\bwidth\s*<=/;

/** Each `@media` prelude in a stylesheet, comments removed. */
const mediaQueries = (path: string): string[] => {
  const css = readFileSync(new URL(path, DIST), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  return [...css.matchAll(/@media\b([^{]*)\{/g)].map((match) =>
    (match[1] ?? '').trim(),
  );
};

describe('the game’s built CSS (#323 AC2)', () => {
  it('is there to read', () => {
    expect(stylesheets().length).toBeGreaterThan(0);
  });

  it('never narrows a layout by width: wider layouts use min-width', () => {
    const refused = stylesheets().flatMap((path) =>
      mediaQueries(path)
        .filter((query) => NARROWS_BY_WIDTH.test(query))
        .map((query) => `${path}: @media ${query}`),
    );
    expect(refused).toEqual([]);
  });
});
