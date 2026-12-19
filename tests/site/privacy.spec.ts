import { expect, test } from '@playwright/test';
import { COPY, LEGAL } from '../../apps/site/src/copy';
import { pagePath, type LegalLocale } from '../../apps/site/src/i18n';
import { SITE_DOOR } from '../../apps/site/worker/site-door';
import { foreignTo } from './beacon';

/**
 * The site's privacy notice on dev (#423), through the dev front door, in
 * each language it is written in: the approved text in its order, the words
 * naming the support form linked to the support page (no page shows an email
 * address, global rule 2026-11-23), and nothing stored on the visitor's
 * device or fetched from another host but Cloudflare's beacon (AC1, AC4).
 * One journey per language, every check in it; real clicks only (global
 * real-tests rule).
 */
const DOOR = `https://${SITE_DOOR}`;

const notice = (locale: LegalLocale) => {
  const legal = LEGAL[locale].privacy;
  const lines = [
    legal.intro,
    ...legal.sections.flatMap((section) => section.paragraphs),
  ];
  const linked = lines.filter((line) => line.includes(legal.supportLink));

  test(`the ${locale} privacy notice: the approved text in order, the support form linked, nothing stored and no other host reached (#423 AC1, AC4)`, async ({
    page,
    context,
  }) => {
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));
    const cookiesBefore = await context.cookies();

    const response = await page.goto(`${DOOR}${pagePath(locale, 'privacy')}`);
    expect(response?.status(), 'the privacy page').toBe(200);
    await expect(page.locator('h1')).toHaveText(legal.title);
    await expect(page.locator('[data-governing-language]')).toHaveText(
      legal.governs,
    );
    await expect(page.locator('h2')).toHaveText(
      legal.sections.map((section) => section.heading),
    );
    await expect(page.locator('[data-legal-text]')).toHaveText(lines);

    const links = page.getByRole('link', { name: legal.supportLink });
    await expect(links, 'one link per line naming the form').toHaveCount(
      linked.length,
    );
    // runtime population: the links the page draws, counted just above
    for (const link of await links.all())
      await expect(link).toHaveAttribute('href', pagePath(locale, 'support'));

    await page.waitForLoadState('networkidle');
    expect(await context.cookies(), 'no cookie set by the page').toEqual(
      cookiesBefore,
    );
    expect(
      await page.evaluate(() => [localStorage.length, sessionStorage.length]),
      'nothing in local or session storage',
    ).toEqual([0, 0]);
    expect(requested.length, 'the watch saw the page load').toBeGreaterThan(0);
    expect(foreignTo(DOOR, requested), 'no other host reached').toEqual([]);

    await links.first().click();
    await expect(page).toHaveURL(`${DOOR}${pagePath(locale, 'support')}`);
    await expect(page.locator('h1')).toHaveText(COPY[locale].titles.support);
  });
};

notice('en');
notice('id');
