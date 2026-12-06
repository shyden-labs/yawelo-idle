import { expect, test } from '@playwright/test';
import { LEGAL } from '../../apps/site/src/copy';
import type { LegalLocale } from '../../apps/site/src/i18n';
import { SITE_DOOR } from '../../apps/site/worker/site-door';
import { BEACON } from './beacon';

/**
 * The privacy notice on dev (#423), through the dev front door, in both legal
 * languages. One journey per page makes every check (global one-journey
 * rule): the approved text, in order; the support form as the only route for
 * requests; and the website spec §8 privacy guard, no cookie set and no host
 * reached but the site's own and Cloudflare's beacon (W17), with a count of
 * the site's own requests so an empty recorder cannot pass.
 */
const DOOR = `https://${SITE_DOOR}`;
/** The test harness's own key through the door, never set by the page. */
const DEV_PASS_COOKIE = '__Host-devpass';

const privacyPage = (locale: LegalLocale, path: string, support: string) => {
  test(`the ${locale} privacy notice: the approved text in order, the support form linked, no cookie set and no other host reached (#423 AC1, AC4)`, async ({
    page,
    context,
  }) => {
    const origins = new Set<string>();
    const setCookies: string[] = [];
    let ownRequests = 0;
    page.on('request', (request) => {
      const { origin, protocol } = new URL(request.url());
      if (protocol !== 'https:' && protocol !== 'http:') return;
      origins.add(origin);
      if (origin === DOOR) ownRequests += 1;
    });
    page.on('response', async (response) => {
      const cookie = await response.headerValue('set-cookie');
      if (cookie !== null) setCookies.push(`${response.url()}: ${cookie}`);
    });

    const response = await page.goto(`${DOOR}${path}`);
    expect(response?.status(), 'the privacy page').toBe(200);
    await page.waitForLoadState('networkidle');

    const legal = LEGAL[locale].privacy;
    await expect(page.locator('h1')).toHaveText(legal.title);
    await expect(page.locator('[data-governing-language]')).toHaveText(
      legal.governs,
    );
    await expect(page.locator('main h2')).toHaveText(
      legal.sections.map((section) => section.heading),
    );
    await expect(page.locator('[data-legal-text]')).toHaveText([
      legal.intro,
      ...legal.sections.flatMap((section) => section.paragraphs),
    ]);
    const supportLinks = page.locator('[data-legal-text] a');
    await expect(supportLinks).toHaveText([
      legal.supportLink,
      legal.supportLink,
    ]);
    for (const link of await supportLinks.all())
      await expect(link).toHaveAttribute('href', support);

    expect(ownRequests, 'the site’s own requests counted').toBeGreaterThan(0);
    expect(
      [...origins].filter((origin) => ![DOOR, BEACON].includes(origin)),
      'hosts reached besides the site and the beacon',
    ).toEqual([]);
    expect(setCookies, 'cookies the page set').toEqual([]);
    expect(
      (await context.cookies())
        .map((cookie) => cookie.name)
        .filter((name) => name !== DEV_PASS_COOKIE),
      'cookies held after the visit',
    ).toEqual([]);
  });
};

privacyPage('en', '/privacy', '/support');
privacyPage('id', '/id/privacy', '/id/support');
