import { expect, test } from '@playwright/test';
import { COPY } from '../../apps/site/src/copy';
import { pagePath, type Locale } from '../../apps/site/src/i18n';
import { press } from '../press';
import { contrast } from './contrast';

/**
 * The production build's "page not found" page in light and dark mode
 * (#125's website amendment: the contrast guard covers every site page in
 * both languages; global rule of 2026-11-25). The page shares the
 * coming-soon page's night sky, which stays dark whatever the setting, so in
 * both modes each text on it (the language switch, the heading, the line
 * under it and the link home) is measured against the sky and against the
 * glow at its centre, the lightest ground any text sits on, then the home
 * link is pressed for real. One test per mode and language.
 */

/** WCAG 2.2 AA for body text; the heading needs only 3:1 but meets this. */
const TEXT_AA = 4.5;

type Mode = 'light' | 'dark';

/** What the page draws: its declared scheme, its grounds and each text. */
interface Look {
  readonly scheme: string;
  readonly sky: string;
  readonly glow: string;
  readonly texts: readonly (readonly [string, string])[];
}

/** A path no page lives at, in the language under test. */
const missing = (locale: Locale): string =>
  `${locale === 'en' ? '' : `/${locale}`}/no-such-page`;

function journey(mode: Mode, locale: Locale): void {
  test(`${mode} mode, ${locale}: the page-not-found page keeps its night sky, every text reads at ${String(TEXT_AA)}:1 on the sky and its glow, and its link goes home (#125)`, async ({
    page,
    hasTouch,
    baseURL,
  }) => {
    const copy = COPY[locale];
    const reply = await page.goto(missing(locale));
    expect(reply?.status(), 'the missing page answers not found').toBe(404);
    expect(
      await page.evaluate(
        () => globalThis.matchMedia('(prefers-color-scheme: dark)').matches,
      ),
      'the browser really is in the mode under test',
    ).toBe(mode === 'dark');

    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.notFoundTitle,
    });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(copy.notFoundTitle);
    await expect(page.locator('.tagline')).toHaveText(copy.notFoundBody);

    const seen: Look = await page.evaluate(() => {
      const colour = (selector: string): string => {
        const element = document.querySelector(selector);
        if (element === null) throw new Error(`no ${selector} on the page`);
        return getComputedStyle(element).color;
      };
      const root = getComputedStyle(document.documentElement);
      return {
        scheme: root.colorScheme,
        sky: getComputedStyle(document.body).backgroundColor,
        glow: root.getPropertyValue('--bg-glow'),
        texts: [
          ['the language switch', colour('[data-language-switch]')],
          ['the heading', colour('h1')],
          ['the line under it', colour('.tagline')],
          ['the link home', colour('main a.home')],
        ],
      };
    });
    expect.soft(seen.scheme, 'the page declares its dark sky').toBe('dark');
    expect
      .soft(contrast(seen.sky, 'rgb(0, 0, 0)'), 'the sky is dark')
      .toBeLessThan(2);
    // runtime population: the four texts the page draws, read above
    for (const [what, colour] of seen.texts) {
      expect
        .soft(contrast(colour, seen.sky), `${what} on the sky`)
        .toBeGreaterThanOrEqual(TEXT_AA);
      expect
        .soft(contrast(colour, seen.glow), `${what} on the glow`)
        .toBeGreaterThanOrEqual(TEXT_AA);
    }

    const home = page.getByRole('link', { name: copy.homeLink });
    await expect(home).toBeVisible();
    await expect(home).toHaveText(copy.homeLink);
    await press(home, hasTouch);
    await expect(page).toHaveURL(
      new URL(pagePath(locale, 'home'), baseURL).href,
    );
    await expect(
      page.getByRole('link', { name: copy.roadmapLink }),
    ).toBeVisible();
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
