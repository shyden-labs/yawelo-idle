import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The contrast of the pages on the Base layout (#1249: the privacy notice and
 * the support pages), measured from the tokens apps/site/src/styles/base.css
 * declares: light in the first `:root` block, dark in the
 * `@media (prefers-color-scheme: dark)` block, which redefines them. WCAG 2.2
 * AA: 4.5:1 for text (SC 1.4.3), 3:1 for control edges and the focus ring
 * (SC 1.4.11). The rendered check is tests/site/base-look.spec.ts.
 */
const CSS = new URL('../../apps/site/src/styles/base.css', import.meta.url);
const DARK = '@media (prefers-color-scheme: dark) {';

type Scheme = 'light' | 'dark';

/** The `--name: #rrggbb;` tokens of the first `:root { … }` block in `text`. */
function rootTokens(text: string): Map<string, string> {
  const open = text.indexOf(':root {');
  if (open < 0) throw new Error('no :root block');
  const close = text.indexOf('}', open);
  const tokens = new Map<string, string>();
  for (const match of text
    .slice(open, close)
    .matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6});/g)) {
    const [, name, value] = match;
    if (name === undefined || value === undefined) throw new Error('bad token');
    tokens.set(name, value);
  }
  return tokens;
}

let read: Record<Scheme, Map<string, string>> | undefined;
/** Read on first use, inside a test, not at collection. */
function tokens(scheme: Scheme): Map<string, string> {
  read ??= (() => {
    const text = readFileSync(CSS, 'utf8');
    const dark = text.indexOf(DARK);
    if (dark < 0) throw new Error(`no ${DARK} block`);
    const light = rootTokens(text.slice(0, dark));
    // Dark redefines tokens; anything it leaves alone keeps its light value.
    return {
      light,
      dark: new Map([...light, ...rootTokens(text.slice(dark))]),
    };
  })();
  return read[scheme];
}

const channel = (hex: string, at: number): number => {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number =>
  0.2126 * channel(hex, 1) +
  0.7152 * channel(hex, 3) +
  0.0722 * channel(hex, 5);
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  if (hi === undefined || lo === undefined) throw new Error('no luminance');
  return (hi + 0.05) / (lo + 0.05);
}

function token(scheme: Scheme, name: string): string {
  const value = tokens(scheme).get(name);
  if (value === undefined) throw new Error(`${scheme}: no ${name}`);
  return value;
}

/** WCAG 2.2's AA minimums: spec values, not counted floors. */
const AA = { text: 4.5, edge: 3 } as const;
type Need = keyof typeof AA;

/** Every colour the pages set, on the ground it sits on, and the ratio it needs. */
const PAIRS: readonly [string, string, string, Need][] = [
  ['body text and headings', '--text', '--bg', 'text'],
  [
    'text on a panel (the dev strip, the support form)',
    '--text',
    '--surface',
    'text',
  ],
  ['quieter text', '--muted', '--bg', 'text'],
  ['links', '--link', '--bg', 'text'],
  ['links on a panel', '--link', '--surface', 'text'],
  ['a button’s text on the link colour', '--on-link', '--link', 'text'],
  ['an error message on a panel', '--error', '--surface', 'text'],
  ['an error message on the page', '--error', '--bg', 'text'],
  ['a field’s edge on a panel', '--border', '--surface', 'edge'],
  ['a field’s edge on the page', '--border', '--bg', 'edge'],
  ['the focus ring', '--focus', '--bg', 'edge'],
  ['the focus ring on a panel', '--focus', '--surface', 'edge'],
];

describe.each(['light', 'dark'] as const)(
  'Base layout contrast, %s (#1249)',
  (scheme) => {
    it.each(PAIRS)(
      '%s: %s on %s meets AA for %s',
      (_what, fore, ground, need) => {
        expect(
          contrast(token(scheme, fore), token(scheme, ground)),
        ).toBeGreaterThanOrEqual(AA[need]);
      },
    );
  },
);

describe('Base layout schemes (#1249)', () => {
  it('light is a light page and dark a dark one, so each follows the visitor’s setting', () => {
    expect(luminance(token('light', '--bg'))).toBeGreaterThan(0.5);
    expect(luminance(token('dark', '--bg'))).toBeLessThan(0.05);
  });
});
