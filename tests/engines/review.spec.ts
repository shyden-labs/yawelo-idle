import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { startReview } from '../../tools/review/server.ts';

/**
 * The review tool in every desktop browser (#107 AC6): the real server on the
 * fixture courses, driven by real clicks. It is a tool for the owner's
 * computer, so it runs on the desktop browsers.
 */
let server: Server | undefined;
let home = '';

test.beforeAll(async () => {
  server = await startReview({
    dir: 'packages/content/test/fixtures',
    port: 0,
  });
  home = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`;
});

test.afterAll(() => {
  server?.close();
});

for (const colorScheme of ['light', 'dark'] as const)
  test(`the owner opens a course, filters it and moves through its items (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(home);
    await page.getByRole('link', { name: 'en-id.min' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      'Yogyakarta',
    );
    await expect(page.getByText('1 of 7', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Next' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Market');
    await page.getByRole('link', { name: 'Previous' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      'Yogyakarta',
    );

    await page.getByLabel('Kind').selectOption('lexicon');
    await page.getByRole('button', { name: 'Filter' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('rumah');
    await expect(
      page.getByText('Rumah saya besar.', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('1 of 1', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Kind')).toHaveValue('lexicon');

    expect(
      await page.evaluate(
        (scheme) => matchMedia(`(prefers-color-scheme: ${scheme})`).matches,
        colorScheme,
      ),
    ).toBe(true);
    const ground = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(ground).toBe(
      colorScheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(18, 18, 18)',
    );
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
    // Contrast was judged, rather than left as undecided.
    expect(axe.passes.map(({ id }) => id)).toContain('color-contrast');
    expect(axe.incomplete).toEqual([]);

    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.reload();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    }
  });
