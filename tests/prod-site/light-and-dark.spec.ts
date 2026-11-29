import { expect, test } from '@playwright/test';
import { COPY } from '../../apps/site/src/copy';
import { pagePath, type Locale } from '../../apps/site/src/i18n';
import { press } from '../press';
import { contrast } from './contrast';

/**
 * The production build in light and dark mode (#425 AC8, global rule of
 * 2026-11-25): the coming-soon page's one link to the live roadmap, measured
 * against the page's own background and the sky's glow behind the text, then
 * pressed for real to reach the roadmap page in the same language. One test
 * per mode and language.
 */

/** WCAG 2.2 AA for body text. */
const TEXT_AA = 4.5;

type Mode = 'light' | 'dark';

interface Colours {
  readonly link: string;
  readonly background: string;
  readonly glow: string;
}

function journey(mode: Mode, locale: Locale): void {
  test(`${mode} mode, ${locale}: the coming-soon link to the roadmap reads at ${String(TEXT_AA)}:1 and opens the roadmap (#425 AC6, AC8)`, async ({
    page,
    hasTouch,
    baseURL,
  }) => {
    const copy = COPY[locale];
    await page.goto(pagePath(locale, 'home'));
    // The browser really is in the mode under test.
    expect(
      await page.evaluate(
        () => globalThis.matchMedia('(prefers-color-scheme: dark)').matches,
      ),
    ).toBe(mode === 'dark');

    const link = page.getByRole('link', { name: copy.roadmapLink });
    await expect(link).toBeVisible();
    await expect(link).toHaveText(copy.roadmapLink);

    const colours: Colours = await link.evaluate((element) => {
      const root = getComputedStyle(document.documentElement);
      return {
        link: getComputedStyle(element).color,
        background: getComputedStyle(document.body).backgroundColor,
        glow: root.getPropertyValue('--bg-glow'),
      };
    });
    expect
      .soft(contrast(colours.link, colours.background), 'link on the page')
      .toBeGreaterThanOrEqual(TEXT_AA);
    expect
      .soft(contrast(colours.link, colours.glow), 'link on the sky’s glow')
      .toBeGreaterThanOrEqual(TEXT_AA);

    await press(link, hasTouch);
    await expect(page).toHaveURL(
      new URL(pagePath(locale, 'roadmap'), baseURL).href,
    );
    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.titles.roadmap,
    });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(copy.titles.roadmap);
  });
}

test.describe('light mode', () => {
  test.use({ colorScheme: 'light' });
  journey('light', 'en');
  journey('light', 'id');
});

test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' });
  journey('dark', 'en');
  journey('dark', 'id');
});
