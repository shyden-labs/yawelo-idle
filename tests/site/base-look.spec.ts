import { expect, test, type Page } from '@playwright/test';
import { COPY, LEGAL } from '../../apps/site/src/copy';
import { pagePath, type LegalLocale } from '../../apps/site/src/i18n';
import { SITE_DOOR } from '../../apps/site/worker/site-door';
import { contrast } from '../prod-site/contrast';

/**
 * The pages on the Base layout on dev (#1249): the privacy notice and the
 * support pages, in the visitor's light or dark setting (global rule of
 * 2026-11-25: rendered in a real browser in each mode, contrast measured).
 * One journey per language and mode: the privacy notice, then a real click
 * on its support link, then the support page's ticket view, every check on
 * each page. Text needs 4.5:1 against the page (WCAG 2.2 SC 1.4.3); the
 * language switch, a control, needs at least that too, being text.
 */
const DOOR = `https://${SITE_DOOR}`;
const TEXT_AA = 4.5;

type Mode = 'light' | 'dark';

/** What one page draws: its ground, and each kind of text on it. */
interface Look {
  readonly scheme: string;
  readonly page: string;
  readonly text: string;
  readonly heading: string;
  readonly link: string;
  readonly strip: string;
  readonly stripGround: string;
}

/** The page's background, from the body or, when the body has none, the root. */
async function look(page: Page): Promise<Look> {
  return page.evaluate(() => {
    const style = (selector: string): CSSStyleDeclaration => {
      const element = document.querySelector(selector);
      if (element === null) throw new Error(`no ${selector} on the page`);
      return getComputedStyle(element);
    };
    const clear = 'rgba(0, 0, 0, 0)';
    const body = style('body').backgroundColor;
    const ground = body === clear ? style('html').backgroundColor : body;
    const strip = style('[data-dev-strip]').backgroundColor;
    return {
      scheme: style('html').colorScheme,
      page: ground,
      text: style('main').color,
      heading: style('h1').color,
      link: style('nav a').color,
      strip: style('[data-dev-strip]').color,
      stripGround: strip === clear ? ground : strip,
    };
  });
}

/** Every check of one page in one mode, soft so each failure is named. */
async function checkLook(page: Page, mode: Mode, where: string): Promise<void> {
  expect(
    await page.evaluate(
      () => globalThis.matchMedia('(prefers-color-scheme: dark)').matches,
    ),
    'the browser really is in the mode under test',
  ).toBe(mode === 'dark');
  const seen = await look(page);
  expect
    .soft(seen.scheme, `${where}: the page declares both schemes`)
    .toBe('light dark');
  // A light page under a light setting, a dark page under a dark one: never
  // the browser's default white at night.
  const againstBlack = contrast(seen.page, 'rgb(0, 0, 0)');
  if (mode === 'dark')
    expect
      .soft(againstBlack, `${where}: the page is dark in dark mode`)
      .toBeLessThan(2);
  else
    expect
      .soft(againstBlack, `${where}: the page is light in light mode`)
      .toBeGreaterThan(10);
  for (const [what, colour] of [
    ['body text', seen.text],
    ['the heading', seen.heading],
    ['the nav links', seen.link],
  ] as const)
    expect
      .soft(contrast(colour, seen.page), `${where}: ${what} on the page`)
      .toBeGreaterThanOrEqual(TEXT_AA);
  expect
    .soft(contrast(seen.strip, seen.stripGround), `${where}: the dev strip`)
    .toBeGreaterThanOrEqual(TEXT_AA);
  await page.screenshot({
    path: test.info().outputPath(`look-${where}.png`),
    fullPage: true,
  });
}

function journey(mode: Mode, locale: LegalLocale): void {
  test(`${mode} mode, ${locale}: the privacy notice and the support pages follow the setting, every text at ${String(TEXT_AA)}:1 and the form links underlined (#1249 AC1, AC2, AC3)`, async ({
    page,
  }) => {
    const legal = LEGAL[locale].privacy;
    const copy = COPY[locale];

    const privacy = await page.goto(`${DOOR}${pagePath(locale, 'privacy')}`);
    expect(privacy?.status(), 'the privacy page').toBe(200);
    await expect(page.locator('h1')).toHaveText(legal.title);
    await checkLook(page, mode, 'privacy');
    // AC3: each link to the support form is underlined, so it reads as a
    // link without relying on its colour (WCAG 2.2 SC 1.4.1).
    const formLinks = page.getByRole('link', { name: legal.supportLink });
    expect(
      await formLinks.count(),
      'the notice links the form',
    ).toBeGreaterThan(0);
    // runtime population: the form links the notice draws, counted above
    for (const formLink of await formLinks.all()) {
      const decoration = await formLink.evaluate(
        (element) => getComputedStyle(element).textDecorationLine,
      );
      expect
        .soft(decoration, 'privacy: a support-form link is underlined')
        .toContain('underline');
    }

    await page.getByRole('link', { name: legal.supportLink }).first().click();
    await expect(page).toHaveURL(`${DOOR}${pagePath(locale, 'support')}`);
    // A click resolves before the new page's stylesheet has loaded, unlike
    // page.goto, which waits for the load event; the browser paints nothing
    // until then, so neither does the test measure.
    await page.waitForLoadState('load');
    await expect(page.locator('h1')).toHaveText(copy.titles.support);
    await checkLook(page, mode, 'support');

    const ticket = await page.goto(
      `${DOOR}${pagePath(locale, 'supportTicket')}`,
    );
    expect(ticket?.status(), 'the ticket page').toBe(200);
    await expect(page.locator('h1')).toHaveText(copy.titles.supportTicket);
    await checkLook(page, mode, 'ticket');
    expect(false, 'scratch: fail so site-smoke uploads the looks').toBe(true);
  });
}

test.describe('light', () => {
  test.use({ colorScheme: 'light' });
  journey('light', 'en');
  journey('light', 'id');
});

test.describe('dark', () => {
  test.use({ colorScheme: 'dark' });
  journey('dark', 'en');
  journey('dark', 'id');
});
