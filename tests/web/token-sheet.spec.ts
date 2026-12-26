import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * The token sheet as each browser paints it (#125 AC6): every colour,
 * spacing, radius and type token of the game's theme, drawn in the built game
 * for each course on screen and in print, against the picture kept in
 * `pictures/token-sheet/<platform>/<browser>/`. The computed-style tests in
 * `shell.spec.ts` check the values; this shows what they look like together.
 * Motion and motif-strength tokens draw nothing still, so they are left out.
 */
const THEME = readFileSync(
  new URL('../../packages/ui/src/theme.css', import.meta.url),
  'utf8',
);
const rootBlock = /:root\s*\{([^}]*)\}/.exec(THEME)?.[1] ?? '';
const TOKENS = [...rootBlock.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(
  ([, name = '', value = '']) => ({ name, value: value.trim() }),
);
const COLOURS = TOKENS.filter(({ value }) => value.startsWith('#')).map(
  ({ name }) => name,
);
const of = (prefix: string) =>
  TOKENS.filter(({ name }) => name.startsWith(prefix)).map(({ name }) => name);
const SHEET = {
  colours: COLOURS,
  spaces: of('--space-'),
  radii: of('--radius-'),
  texts: of('--text-'),
};

const CASES = (['en-id', 'id-en'] as const).flatMap((course) =>
  (['screen', 'print'] as const).map((media) => ({ course, media })),
);

for (const { course, media } of CASES)
  test(`the token sheet looks like its picture, ${course} on ${media} (#125)`, async ({
    page,
  }, testInfo) => {
    // A sheet that lost its tokens would still match an empty picture.
    expect(SHEET.colours.length).toBeGreaterThanOrEqual(12);
    expect(SHEET.spaces).toHaveLength(5);
    expect(SHEET.radii).toHaveLength(2);
    expect(SHEET.texts).toHaveLength(4);

    await page.emulateMedia({ media, colorScheme: 'dark' });
    await page.goto('/play/');
    await page.evaluate(
      ([sheet, name]) => {
        document.documentElement.dataset['course'] = name;
        const root = document.createElement('div');
        root.id = 'token-sheet';
        root.style.cssText =
          'position: fixed; inset: 0 auto auto 0; width: 480px; padding: 8px;' +
          ' background: var(--bg); color: var(--ink); font: 12px/1.2 monospace';
        const row = (label: string, style: string, text = '') => {
          const line = document.createElement('div');
          line.style.cssText =
            'display: flex; align-items: center; gap: 8px; margin: 2px 0';
          const sample = document.createElement('span');
          sample.style.cssText = style;
          sample.textContent = text;
          const caption = document.createElement('span');
          caption.textContent = label;
          line.append(sample, caption);
          root.append(line);
        };
        for (const token of sheet.colours)
          row(
            token,
            `display: inline-block; width: 48px; height: 16px; background: var(${token}); border: 1px solid var(--ink)`,
          );
        for (const token of sheet.spaces)
          row(
            token,
            `display: inline-block; width: var(${token}); height: 8px; background: var(--gold)`,
          );
        for (const token of sheet.radii)
          row(
            token,
            `display: inline-block; width: 48px; height: 24px; border-radius: var(${token}); background: var(--surface); border: 1px solid var(--line)`,
          );
        for (const token of sheet.texts)
          row(token, `font-size: var(${token}); color: var(--ink)`, 'Aa 12');
        document.body.append(root);
      },
      [SHEET, course] as const,
    );
    // Same browser, same container: only antialiasing may differ, a little.
    // One token's swatch is about 640 of the sheet's ~250,000 points, so the
    // ratio stays below it: at 1% a whole changed colour passed (PR #1345).
    await expect(page.locator('#token-sheet')).toHaveScreenshot(
      [
        'token-sheet',
        process.platform,
        testInfo.project.name,
        `${course}-${media}.png`,
      ],
      { threshold: 0.1, maxDiffPixelRatio: 0.001 },
    );
  });
