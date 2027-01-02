import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../../apps/site/src/copy';
import type { Locale } from '../../apps/site/src/i18n';
import { SITE_DOOR } from '../../apps/site/worker/site-door';
import { supportPolicy } from '../../apps/site/worker/support';
import { BEACON } from './beacon';

/**
 * The support pages on dev (#860), through the dev front door: the only dev
 * origin ShyDesk allows its piece on (relayed by shydesk-b1, 2026-11-22).
 * ShyDesk's piece is loaded from ShyDesk's own dev host and talks straight to
 * it; Yawelo Idle forwards nothing (Shyden, 2026-11-22). Real clicks only
 * (global real-tests rule).
 */
const DOOR = `https://${SITE_DOOR}`;
const SHYDESK_DEV = 'https://shydesk.shydesk-non-prod.workers.dev';
const TURNSTILE = 'https://challenges.cloudflare.com';
const ALLOWED = [DOOR, SHYDESK_DEV, TURNSTILE, BEACON];
/** A made-up token: the ticket view opens and says what it says about it. */
const TOKEN = '#t=not-a-real-ticket';

/** Every origin the page reaches, and every policy refusal the browser reports. */
function watch(page: Page): { origins: Set<string>; refusals: string[] } {
  const origins = new Set<string>();
  const refusals: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'https:' || url.protocol === 'http:')
      origins.add(url.origin);
  });
  page.on('console', (message) => {
    if (/content.security.policy|refused to/i.test(message.text()))
      refusals.push(message.text());
  });
  return { origins, refusals };
}

/**
 * ShyDesk's piece, drawn: its Email field, found by its label inside the
 * piece's open shadow root (relayed by shydesk-b1, 2026-11-22: ShyDesk's own
 * e2e finds its controls by label).
 */
const pieceField = (page: Page) =>
  page.locator('shydesk-support').getByLabel('Email');

/**
 * The widths the support page is measured at (#1475): the narrowest of each
 * band in which the piece's width changes (it is the page's width less the
 * body's 1rem padding each side, up to the body's 42rem, so from 704 px it
 * stops growing), and the widest the site ships. ShyDesk's guide
 * (shyden-labs/shydesk docs/embedding.md, "Reserve its space") reserves the
 * tallest form measured at each band's narrowest width.
 */
const WIDTHS = [320, 375, 640, 3440] as const;
const MODES = ['light', 'dark'] as const;
/**
 * How much the reserve may exceed the ready form in one browser: the page
 * reserves the tallest browser's form. This suite's first run measured our
 * own form on DEV (run 52430882969): Chromium, Firefox, WebKit and Edge
 * differ by at most 0.5 px at every width, locale and mode (#1475).
 */
const RESERVE_SLACK = 1;

/**
 * Records every height ShyDesk's piece takes, from the first render after
 * the page is parsed (before its deferred script runs) to the ready form: a
 * ResizeObserver reports the piece's box at each rendering update, the first
 * as soon as the page's stylesheet lets it paint. The piece's box changing
 * height moves everything below it, which is the layout shift the page must
 * not make (web.dev, "Optimize Cumulative Layout Shift"). Measured this way,
 * not with the Layout Instability API, which only Chromium has, so the same
 * check runs in every desktop browser.
 */
function recordPieceHeights(): void {
  const heights: number[] = [];
  Object.assign(globalThis, { pieceHeights: heights });
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    const piece = document.querySelector('shydesk-support');
    if (piece === null) return;
    new ResizeObserver((entries) => {
      for (const entry of entries)
        heights.push(entry.borderBoxSize[0]?.blockSize ?? Number.NaN);
    }).observe(piece);
  });
}

/** The heights recorded by `recordPieceHeights`, rounded to a 100th of a px. */
const pieceHeights = (page: Page) =>
  page.evaluate(() =>
    (globalThis as unknown as { pieceHeights: number[] }).pieceHeights.map(
      (height) => Math.round(height * 100) / 100,
    ),
  );

/**
 * The ready form's own height, without the page's reserve: the piece's
 * min-height is lifted for one read and put back.
 */
const formHeight = (page: Page) =>
  page.locator('shydesk-support').evaluate((piece: HTMLElement) => {
    piece.style.minHeight = '0px';
    const height = piece.getBoundingClientRect().height;
    piece.style.removeProperty('min-height');
    return height;
  });

/** The height the page reserves for the piece, from its computed min-height. */
const reserved = (page: Page) =>
  page
    .locator('shydesk-support')
    .evaluate((piece) => Number.parseFloat(getComputedStyle(piece).minHeight));

const contactPage = (locale: Locale, path: string) => {
  test(`the ${locale} support page: ShyDesk’s form from ShyDesk’s host, the page’s words and policy, and no other host reached, the page keeping still while the form loads (#860 AC1, AC5, AC6; #1475 AC2, AC3)`, async ({
    page,
  }) => {
    const seen = watch(page);
    const response = await page.goto(`${DOOR}${path}`);
    expect(response?.status(), 'the support page').toBe(200);
    expect(response?.headers()['content-security-policy']).toBe(
      supportPolicy(SHYDESK_DEV, 'contact'),
    );
    await expect(page.locator('h1')).toHaveText(COPY[locale].titles.support);
    await expect(page.locator('[data-support-intro]')).toHaveText(
      COPY[locale].support.intro,
    );
    const piece = page.locator('shydesk-support');
    await expect(piece).toHaveAttribute('product', 'yawelo-idle');
    await expect(piece).toHaveAttribute('view', 'contact');
    await expect(piece).toHaveAttribute('lang', locale);
    await expect(pieceField(page), 'ShyDesk’s form, drawn').toBeVisible();
    await expect(page.locator('[data-support-failed]')).toBeHidden();
    expect([...seen.origins].filter((o) => !ALLOWED.includes(o))).toEqual([]);
    expect(seen.origins.has(SHYDESK_DEV), 'ShyDesk’s host reached').toBe(true);
    expect(seen.refusals).toEqual([]);

    // #1475 AC2 and AC3: the page holds one height for the piece from first
    // paint to the ready form, and that height is the ready form's own.
    await page.addInitScript(recordPieceHeights);
    for (const mode of MODES)
      for (const width of WIDTHS)
        await test.step(`${String(width)} px wide, ${mode} mode: the page keeps still while ShyDesk’s form loads (#1475 AC2, AC3)`, async () => {
          await page.emulateMedia({ colorScheme: mode });
          await page.setViewportSize({ width, height: 900 });
          await page.goto(`${DOOR}${path}`);
          await expect(piece).toHaveAttribute('data-state', 'ready');
          await expect(pieceField(page), 'ShyDesk’s form, drawn').toBeVisible();
          const heights = await pieceHeights(page);
          const form = await formHeight(page);
          const reserve = await reserved(page);
          console.log(
            `#1475 ${locale} ${String(width)} px ${mode}: form ${String(form)} px, reserved ${String(reserve)} px, piece heights ${heights.join(' ')}`,
          );
          expect
            .soft(
              new Set(heights).size,
              `one height from first paint to the ready form (seen: ${heights.join(', ')} px)`,
            )
            .toBe(1);
          expect
            .soft(reserve, 'the reserve holds the ready form')
            .toBeGreaterThanOrEqual(form);
          expect
            .soft(
              reserve - form,
              'the reserve is the ready form’s height, not more',
            )
            .toBeLessThanOrEqual(RESERVE_SLACK);
        });
  });
};

contactPage('en', '/support');
contactPage('id', '/id/support');

test.describe('a browser preferring Indonesian', () => {
  test.use({ locale: 'id-ID' });

  test('opens the email’s ticket link on the Indonesian ticket page, keeps the token through the language switch, and is not sent back (#860 AC1, AC4)', async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(`${DOOR}/support/ticket${TOKEN}`);
    await expect(page).toHaveURL(`${DOOR}/id/support/ticket${TOKEN}`);
    await expect(page.locator('h1')).toHaveText(COPY.id.titles.supportTicket);
    await expect(page.locator('[data-support-intro]')).toHaveText(
      COPY.id.support.ticketIntro,
    );
    const piece = page.locator('shydesk-support');
    await expect(piece).toHaveAttribute('view', 'ticket');
    await expect(piece).toHaveAttribute('lang', 'id');
    await expect(page.locator('[data-support-failed]')).toBeHidden();
    await page.locator('[data-language-switch]').click();
    await expect(page).toHaveURL(`${DOOR}/support/ticket${TOKEN}`);
    await expect(page.locator('shydesk-support')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveText(COPY.en.titles.supportTicket);
    expect([...seen.origins].filter((o) => !ALLOWED.includes(o))).toEqual([]);
    expect(seen.refusals).toEqual([]);
  });
});

test.describe('a browser preferring English', () => {
  test.use({ locale: 'en-GB' });

  test('opens the email’s ticket link on the English ticket page and keeps the token through the language switch (#860 AC1, AC4)', async ({
    page,
  }) => {
    const seen = watch(page);
    const response = await page.goto(`${DOOR}/support/ticket${TOKEN}`);
    await expect(page).toHaveURL(`${DOOR}/support/ticket${TOKEN}`);
    await expect(page.locator('h1')).toHaveText(COPY.en.titles.supportTicket);
    expect(response?.headers()['content-security-policy']).toBe(
      supportPolicy(SHYDESK_DEV, 'ticket'),
    );
    await expect(page.locator('[data-support-intro]')).toHaveText(
      COPY.en.support.ticketIntro,
    );
    await expect(page.locator('shydesk-support')).toHaveAttribute(
      'view',
      'ticket',
    );
    await page.locator('[data-language-switch]').click();
    await expect(page).toHaveURL(`${DOOR}/id/support/ticket${TOKEN}`);
    await expect(page.locator('shydesk-support')).toHaveAttribute('lang', 'id');
    expect([...seen.origins].filter((o) => !ALLOWED.includes(o))).toEqual([]);
    // No analytics on a page whose address holds the ticket's token (#1567).
    expect(
      [...seen.origins].filter((o) => o.includes('cloudflareinsights')),
    ).toEqual([]);
    expect(seen.refusals).toEqual([]);
  });
});
