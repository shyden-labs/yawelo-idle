import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The website wears the game's colours (#125; Shyden, 2026-12-27: "Move site
 * to game's palette"). One sheet decides them, packages/ui/src/theme.css:
 * every colour token of the site's two sheets is read here and must equal
 * the game token it is named after. On screen the site takes the game's
 * night (its `:root`); in light mode and in print it takes the game's own
 * light redefinition (theme.css's `@media print` block). The ratios each
 * pair reaches are measured by base-contrast and holding-contrast.
 */
const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

/** The `--name: #rrggbb;` tokens of the first `{ … }` block after `opener`. */
function block(text: string, opener: string): Map<string, string> {
  const open = text.indexOf(opener);
  if (open < 0) throw new Error(`no ${opener} block`);
  const start = text.indexOf('{', open + opener.length - 1);
  const close = text.indexOf('}', start);
  const tokens = new Map<string, string>();
  for (const match of text
    .slice(start, close)
    .matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6});/g)) {
    const [, name, value] = match;
    if (name === undefined || value === undefined) throw new Error('bad token');
    tokens.set(name, value);
  }
  return tokens;
}

type Sheet = 'base' | 'holding';
type Scheme = 'night' | 'light';

let cache:
  | {
      game: Record<Scheme | 'id-en', Map<string, string>>;
      site: Record<`${Sheet} ${Scheme}`, Map<string, string>>;
    }
  | undefined;
/** Read on first use, inside a test, not at collection. */
function sheets(): NonNullable<typeof cache> {
  cache ??= (() => {
    const theme = read('packages/ui/src/theme.css');
    const base = read('apps/site/src/styles/base.css');
    const holding = read('apps/site/src/styles/holding.css');
    return {
      game: {
        night: block(theme, ':root {'),
        'id-en': block(theme, ":root[data-course='id-en'] {"),
        light: block(theme, '@media print {'),
      },
      site: {
        'base night': block(base, '@media (prefers-color-scheme: dark) {'),
        'base light': block(base, ':root {'),
        'holding night': block(holding, ':root {'),
        'holding light': block(holding, '@media print {'),
      },
    };
  })();
  return cache;
}

function gameToken(scheme: Scheme | 'id-en', name: string): string {
  const value = sheets().game[scheme].get(name);
  if (value === undefined) throw new Error(`game ${scheme}: no ${name}`);
  return value;
}

/**
 * Each site token, and the game token (and scheme) it must equal. id-en's
 * gold is the deeper gold the pill's gradient ends on.
 */
const MAP: readonly [Sheet, Scheme, string, Scheme | 'id-en', string][] = [
  ['base', 'night', '--bg', 'night', '--bg'],
  ['base', 'night', '--surface', 'night', '--surface'],
  ['base', 'night', '--text', 'night', '--ink'],
  ['base', 'night', '--muted', 'night', '--ink-muted'],
  ['base', 'night', '--link', 'night', '--gold'],
  ['base', 'night', '--on-link', 'night', '--bg'],
  ['base', 'night', '--border', 'night', '--line'],
  ['base', 'night', '--focus', 'night', '--gold'],
  ['base', 'light', '--bg', 'light', '--bg'],
  ['base', 'light', '--surface', 'light', '--surface'],
  ['base', 'light', '--text', 'light', '--ink'],
  ['base', 'light', '--muted', 'light', '--ink-muted'],
  ['base', 'light', '--link', 'light', '--gold'],
  ['base', 'light', '--on-link', 'light', '--bg'],
  ['base', 'light', '--border', 'light', '--line'],
  ['base', 'light', '--focus', 'light', '--gold'],
  ['holding', 'night', '--bg', 'night', '--bg'],
  ['holding', 'night', '--bg-glow', 'night', '--surface'],
  ['holding', 'night', '--text', 'night', '--ink'],
  ['holding', 'night', '--muted', 'night', '--ink-muted'],
  ['holding', 'night', '--gold', 'night', '--gold'],
  ['holding', 'night', '--focus', 'night', '--gold'],
  ['holding', 'night', '--pill-from', 'night', '--gold'],
  ['holding', 'night', '--pill-to', 'id-en', '--gold'],
  ['holding', 'night', '--pill-text', 'night', '--bg'],
  ['holding', 'night', '--cta-bg', 'night', '--surface'],
  ['holding', 'light', '--gold', 'light', '--gold'],
];

describe("the website's colours are the game's (#125)", () => {
  it.each(MAP)(
    '%s, %s: %s is the game’s %s %s',
    (sheet, scheme, name, gameScheme, gameName) => {
      expect(sheets().site[`${sheet} ${scheme}`].get(name)).toBe(
        gameToken(gameScheme, gameName),
      );
    },
  );

  it('keeps none of the old navy and mint in either site sheet', () => {
    const old = ['#050816', '#0c1838', '#7ff3cf', '#00664a', '#6ff0a8'];
    const text = `${read('apps/site/src/styles/base.css')}\n${read('apps/site/src/styles/holding.css')}`;
    expect(old.filter((hex) => text.includes(hex))).toEqual([]);
  });
});
