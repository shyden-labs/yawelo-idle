import { expect, test, type Page, type Response } from '@playwright/test';
import { COPY } from '../../apps/site/src/copy';
import { pagePath, type Locale } from '../../apps/site/src/i18n';
import { press } from '../press';
import { contrast } from './contrast';

/**
 * The production build in light and dark mode (#425 AC8, global rule of
 * 2026-11-25): the coming-soon page's one link to the live roadmap, measured
 * against the page's own background and the sky's glow behind the text, then
 * pressed for real to reach the roadmap page in the same language. One test
 * per mode and language. The same journey proves the page fits one screen at
 * each size with the button on it, and that the link is a button: its own
 * background, its text read against it (Shyden, 2026-11-30, #1190).
 */

/**
 * The beacon's address in Cloudflare's manual snippet, which each page adds
 * itself while the visitor counts (#1567), with the site token its build
 * stamped in. CI builds with a placeholder token of the real shape.
 */
const VISIT_BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const VISIT_TOKEN = process.env.YAWELO_VISIT_COUNTER_TOKEN ?? '';

/**
 * The page added Cloudflare's beacon itself, once, with its build's token;
 * Cloudflare served it; and the page's policy refused nothing (#1567).
 */
async function expectCounted(
  page: Page,
  served: Promise<Response>,
): Promise<void> {
  const beacon = await served;
  expect.soft(beacon.status(), `Cloudflare served ${VISIT_BEACON}`).toBe(200);
  const own = page.locator(`script[src="${VISIT_BEACON}"]`);
  await expect.soft(own).toHaveCount(1);
  await expect
    .soft(own)
    .toHaveAttribute('data-cf-beacon', JSON.stringify({ token: VISIT_TOKEN }));
  expect
    .soft(
      await page.evaluate(
        () => (window as unknown as { __violations: string[] }).__violations,
      ),
    )
    .toEqual([]);
}

/** Portrait phones, a tablet and desktops (#1190 AC2), each a step. */
const SCREENS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

/** WCAG 2.2 AA for body text. */
const TEXT_AA = 4.5;

type Mode = 'light' | 'dark';

interface Colours {
  readonly link: string;
  readonly button: string;
}

/** How far the page overflows the screen, and where the button sits. */
interface Fit {
  readonly down: number;
  readonly sideways: number;
  readonly buttonTop: number;
  readonly buttonBottom: number;
  readonly height: number;
}

function journey(mode: Mode, locale: Locale): void {
  test(`${mode} mode, ${locale}: the coming-soon page fits one screen at every size, its roadmap button reads at ${String(TEXT_AA)}:1 and opens the roadmap (#425 AC6, AC8, #1190)`, async ({
    page,
    hasTouch,
    baseURL,
  }) => {
    const copy = COPY[locale];
    // No fallback: a run without the build's token fails here naming it.
    expect(VISIT_TOKEN, 'YAWELO_VISIT_COUNTER_TOKEN for the build').toMatch(
      /^[0-9a-f]{32}$/,
    );
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.defineProperty(window, '__violations', { value: seen });
      document.addEventListener('securitypolicyviolation', (event) => {
        seen.push(`${event.violatedDirective} ${event.blockedURI}`);
      });
    });
    const homeBeacon = page.waitForResponse(VISIT_BEACON, { timeout: 15_000 });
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
    await test.step('the coming-soon page counts the visit', async () => {
      await expectCounted(page, homeBeacon);
    });

    const colours: Colours = await link.evaluate((element) => {
      const style = getComputedStyle(element);
      return { link: style.color, button: style.backgroundColor };
    });
    // A button, not a bare link: a solid background of its own.
    expect
      .soft(colours.button, 'the link has a background of its own')
      .toMatch(/^rgb\(/);
    expect
      .soft(contrast(colours.link, colours.button), 'text on the button')
      .toBeGreaterThanOrEqual(TEXT_AA);

    // one scenario: widths go inside one journey, each a step (global rule, 2026-11-13).
    for (const screen of SCREENS) {
      const size = `${String(screen.width)}×${String(screen.height)}`;
      // Each width its own step, so the started reporter names the one a
      // stall is in (#1484, #1502).
      await test.step(size, async () => {
        await page.setViewportSize(screen);
        await page.reload();
        await expect(link).toBeVisible();
        const fit: Fit = await link.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const root = document.documentElement;
          return {
            down: root.scrollHeight - window.innerHeight,
            sideways: root.scrollWidth - window.innerWidth,
            buttonTop: box.top,
            buttonBottom: box.bottom,
            height: window.innerHeight,
          };
        });
        expect
          .soft(fit.down, `${size}: no scrolling down`)
          .toBeLessThanOrEqual(0);
        expect
          .soft(fit.sideways, `${size}: no scrolling sideways`)
          .toBeLessThanOrEqual(0);
        expect
          .soft(fit.buttonTop, `${size}: the button starts on screen`)
          .toBeGreaterThanOrEqual(0);
        expect
          .soft(fit.buttonBottom, `${size}: the button ends on screen`)
          .toBeLessThanOrEqual(fit.height);
      });
    }

    await test.step('the roadmap button opens the roadmap', async () => {
      const roadmapBeacon = page.waitForResponse(VISIT_BEACON, {
        timeout: 15_000,
      });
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
      await expectCounted(page, roadmapBeacon);
    });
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
