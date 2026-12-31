import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

/**
 * The tab icon (#1055). Without one, branded Chrome and Edge ask for
 * /favicon.ico and log a 404 (measured on PR #1054). The game and the site
 * each declare the same SVG icon, served from their own origin, so
 * `default-src 'self'` admits it and no browser falls back to /favicon.ico.
 */

const GAME_ICON = 'apps/web/public/play/favicon.svg';
const SITE_ICON = 'apps/site/public/favicon.svg';

const PAGES: [string, string, string][] = [
  ['the game', 'apps/web/play/index.html', '/play/favicon.svg'],
  ['the site', 'apps/site/src/layouts/Base.astro', '/favicon.svg'],
  ['the holding page', 'apps/site/src/layouts/Holding.astro', '/favicon.svg'],
];

describe.each(PAGES)('%s (#1055)', (_label, page, href) => {
  it('declares the SVG tab icon from its own origin', () => {
    expect(readFileSync(page, 'utf8')).toContain(
      `<link rel="icon" type="image/svg+xml" href="${href}" />`,
    );
  });
});

describe('the icon file (#1055)', () => {
  it('is an SVG with a square view box', () => {
    const svg = readFileSync(GAME_ICON, 'utf8');
    expect(svg).toMatch(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/viewBox="0 0 (\d+) \1"/);
  });

  // Shyden, 2026-12-27 (#125): "(a) Recolour it": the game's night #0b1026
  // and gold #f2c45a, one palette everywhere, replacing #050816, #7ff3cf
  // and #ffd66e.
  it('uses only the game’s night and gold (#125)', () => {
    const colours = readFileSync(GAME_ICON, 'utf8').match(/#[0-9a-f]{6}/gi);
    expect([...new Set(colours)].sort()).toEqual(['#0b1026', '#f2c45a']);
  });

  it('is the design Shyden chose: twin sparkles on the night square (2026-11-21)', () => {
    expect(readFileSync(GAME_ICON, 'utf8')).toBe(
      readFileSync('docs/design/tab-icon/twin-sparkles.svg', 'utf8'),
    );
  });

  // The holding page (production's yaweloidle.com, and its test and dev
  // copies) builds from apps/site/holding/public, not apps/site/public:
  // without its own copy, /favicon.svg answered 404 on dev-holding
  // (measured 2026-11-21 after PR #1056 deployed).
  it('is served by the holding page too, from its own public folder', () => {
    expect(readFileSync('apps/site/holding/public/favicon.svg', 'utf8')).toBe(
      readFileSync(GAME_ICON, 'utf8'),
    );
  });

  it('is the same file for the game and the site', () => {
    expect(readFileSync(SITE_ICON, 'utf8')).toBe(
      readFileSync(GAME_ICON, 'utf8'),
    );
  });
});

/**
 * The .ico fallback at /favicon.ico (#1055 AC2): browsers that ignore the
 * SVG, and every browser before it reads the page, ask for /favicon.ico.
 * One file, rendered once from the chosen design at 16, 32 and 48 px, each
 * image stored as PNG (allowed in ICO since Windows Vista).
 */
const ICO_DESIGN = 'docs/design/tab-icon/twin-sparkles.ico';
const ICO_COPIES = [
  ['the site', 'apps/site/public/favicon.ico'],
  ['the holding page', 'apps/site/holding/public/favicon.ico'],
] as const;

describe.each(ICO_COPIES)('%s’s /favicon.ico (#1055 AC2)', (_label, path) => {
  it('is the .ico rendered from the chosen design', () => {
    expect(readFileSync(path)).toEqual(readFileSync(ICO_DESIGN));
  });
});

describe('the .ico file (#1055 AC2)', () => {
  const ico = (): Buffer => readFileSync(ICO_DESIGN);

  it('is an icon file holding three images', () => {
    const file = ico();
    expect([
      file.readUInt16LE(0),
      file.readUInt16LE(2),
      file.readUInt16LE(4),
    ]).toEqual([0, 1, 3]);
  });

  it('holds 16, 32 and 48 px square images, each a PNG inside the file', () => {
    const file = ico();
    const entries = [0, 1, 2].map((index) => {
      const at = 6 + index * 16;
      const size = file.readUInt32LE(at + 8);
      const offset = file.readUInt32LE(at + 12);
      return {
        width: file.readUInt8(at),
        height: file.readUInt8(at + 1),
        png: file.subarray(offset, offset + 8).toString('hex'),
        inside: offset + size <= file.length,
      };
    });
    expect(entries).toEqual(
      [16, 32, 48].map((px) => ({
        width: px,
        height: px,
        png: '89504e470d0a1a0a',
        inside: true,
      })),
    );
  });
});

/**
 * The .ico's own colours (#125): its 48 px image, decoded in-process, shows
 * the night square and two gold sparkles, and no mint is left anywhere. At
 * 48 px the 64-unit design scales by 0.75: the square's top edge at (24, 2)
 * clears both sparkles, and the sparkles' centres (26, 30) and (47, 44) land
 * on pixels (19, 22) and (35, 33).
 */
describe('the .ico’s colours (#125)', () => {
  const pixels = async (): Promise<{ data: Buffer; width: number }> => {
    const file = readFileSync(ICO_DESIGN);
    const at = 6 + 2 * 16;
    const size = file.readUInt32LE(at + 8);
    const offset = file.readUInt32LE(at + 12);
    const { data, info } = await sharp(file.subarray(offset, offset + size))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width };
  };
  const hex = (data: Buffer, width: number, x: number, y: number): string => {
    const i = (y * width + x) * 4;
    return `#${[data[i], data[i + 1], data[i + 2]]
      .map((v) => (v ?? 0).toString(16).padStart(2, '0'))
      .join('')}`;
  };
  const luminance = (colour: string): number => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const c = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  };

  it('draws the night square and both sparkles in gold', async () => {
    const { data, width } = await pixels();
    expect([
      hex(data, width, 24, 2),
      hex(data, width, 19, 22),
      hex(data, width, 35, 33),
    ]).toEqual(['#0b1026', '#f2c45a', '#f2c45a']);
  });

  it('keeps no mint: no pixel is greener than it is red', async () => {
    const { data } = await pixels();
    const greener: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const [r = 0, g = 0, a = 0] = [data[i], data[i + 1], data[i + 3]];
      if (a > 0 && g > r + 16) greener.push(i / 4);
    }
    expect(greener).toEqual([]);
  });

  // WCAG 2.2 SC 1.4.11: a graphic needs 3:1 against what it sits on.
  it('sets its gold sparkles at least 3:1 against the night square', async () => {
    const { data, width } = await pixels();
    const [lighter, darker] = [
      luminance(hex(data, width, 19, 22)),
      luminance(hex(data, width, 24, 2)),
    ].sort((a, b) => b - a);
    expect(
      ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05),
    ).toBeGreaterThanOrEqual(3);
  });
});
