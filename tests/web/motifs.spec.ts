import { expect, test } from '@playwright/test';
import enId from '../../packages/content/courses/en-id.json' with { type: 'json' };
import idEn from '../../packages/content/courses/id-en.json' with { type: 'json' };
import { motifSvg } from '../../packages/motifs/src/index';

/**
 * Each motif as a browser paints it (#126 AC3), in the built game with its
 * own colours, against the picture kept in `pictures/`. A changed path shows
 * here and in the golden SVG beside the generator's tests.
 */
const MOTIFS = [enId, idEn].flatMap(({ id: course, motifs }) =>
  motifs.map((motif) => ({ course, ...motif })),
);

test('every motif looks like its picture (#126)', async ({ page }) => {
  await page.goto('/play/');
  for (const { course, id, generator, palette } of MOTIFS)
    await test.step(id, async () => {
      await page.evaluate(
        ([svg, name]) => {
          document.documentElement.dataset['course'] = name;
          const swatch = document.createElement('div');
          swatch.id = 'swatch';
          swatch.style.cssText =
            'position: fixed; inset: 0 auto auto 0; width: 192px; height: 192px';
          const drawn = new DOMParser().parseFromString(svg, 'image/svg+xml');
          swatch.append(document.importNode(drawn.documentElement, true));
          document.getElementById('swatch')?.remove();
          document.body.append(swatch);
        },
        [motifSvg(generator, palette, 96), course] as const,
      );
      // Browsers soften edges a little differently; 3% of the points may.
      await expect
        .soft(page.locator('#swatch'))
        .toHaveScreenshot(`${id}.png`, { maxDiffPixelRatio: 0.03 });
    });
});
