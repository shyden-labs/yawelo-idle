import type { Page } from '@playwright/test';

/**
 * The lightest and darkest points of a screenshot, as WCAG relative
 * luminance (0 to 1). The picture is read in a blank page of its own, so the
 * page under test keeps its Content Security Policy.
 */
export async function brightness(
  page: Page,
  png: Buffer,
): Promise<{ readonly lightest: number; readonly darkest: number }> {
  const reader = await page.context().newPage();
  const found = await reader.evaluate(
    async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (context === null) throw new Error('this browser has no 2d canvas');
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const channel = (value: number): number =>
        value <= 0.04045 * 255
          ? value / 255 / 12.92
          : ((value / 255 + 0.055) / 1.055) ** 2.4;
      let lightest = 0;
      let darkest = 1;
      for (let at = 0; at < data.length; at += 4) {
        const light =
          0.2126 * channel(data[at] ?? 0) +
          0.7152 * channel(data[at + 1] ?? 0) +
          0.0722 * channel(data[at + 2] ?? 0);
        lightest = Math.max(lightest, light);
        darkest = Math.min(darkest, light);
      }
      return { lightest, darkest };
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );
  await reader.close();
  return found;
}
