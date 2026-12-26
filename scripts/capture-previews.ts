/**
 * Takes every page's link preview image (#966): a real screenshot of the top
 * of the page, 1200×630, one per page and language (Shyden's ruling,
 * 2026-11-14, shyden-labs/shyden.co.uk#1158), written to
 * apps/site/holding/public/ as preview-<locale>-<page>.png, which production
 * serves. Commit the pictures it writes; run it again whenever the top of a
 * page changes.
 *
 *   DEV_PASS=<pass> node scripts/capture-previews.ts
 *
 * A page production already serves is taken from production, so the picture
 * is what a visitor sees there. Every other page is taken from DEV
 * (dev.yaweloidle.com), which needs the dev door's pass (#1078), the one the
 * browser suites use; the support pages need DEV because the support form
 * loads only there. DEV's development strip is hidden: it marks the build,
 * not the page.
 */
import { join } from 'node:path';
import type { BrowserContextOptions } from '@playwright/test';
import {
  localesOf,
  pagePath,
  PAGES,
  SITE,
  type Locale,
  type Page,
} from '../apps/site/src/i18n.ts';
import {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  previewImagePath,
} from '../apps/site/src/preview-image.ts';
import { devPassState } from '../tests/dev-pass-cookie.ts';

export const DEV = 'https://dev.yaweloidle.com';
const OUT = new URL('../apps/site/holding/public', import.meta.url).pathname;
/** The pages production serves today: the roadmap joins them with #425. */
const LIVE: ReadonlySet<Page> = new Set(['home']);
/**
 * Run in the page: hides the ticket page's ticket. With an email's link it
 * shows a private ticket, which no picture may hold; without one ShyDesk
 * never finishes loading (scratch run 51940215750). The picture shows the
 * page's heading and words.
 */
const HIDE_TICKET = `document
  .querySelector('shydesk-support')
  .style.setProperty('display', 'none', 'important')`;

/**
 * Run in the page: hides DEV's development strip through the style object,
 * which the support pages' policy (style-src 'self') allows, where it
 * refuses an added stylesheet (scratch run 51937641302).
 */
const HIDE_DEV_STRIP = `document
  .querySelectorAll('[data-dev-strip]')
  .forEach((strip) => strip.style.setProperty('display', 'none', 'important'))`;

/** One picture: the page, its language, and where it is taken from. */
export interface Shot {
  locale: Locale;
  page: Page;
  address: string;
  onLive: boolean;
}

/** The part of a Playwright locator a shot uses. */
export interface ShotLocator {
  count(): Promise<number>;
  locator(selector: string): ShotLocator;
  filter(options: { visible: true }): ShotLocator;
  first(): ShotLocator;
  waitFor(options: { timeout: number }): Promise<void>;
  isVisible(): Promise<boolean>;
}

/** The part of a Playwright page a shot uses. */
export interface ShotTab {
  goto(
    url: string,
    options: { waitUntil: 'load' },
  ): Promise<{ ok(): boolean; status(): number } | null>;
  evaluate(script: string): Promise<unknown>;
  locator(selector: string): ShotLocator;
  screenshot(options: { path: string; type: 'png' }): Promise<unknown>;
}

/** Every page in every language, and the address its picture is taken from. */
export function previewShots(): Shot[] {
  return PAGES.flatMap((page) =>
    localesOf(page).map((locale) => {
      const onLive = LIVE.has(page);
      return {
        locale,
        page,
        address: `${onLive ? SITE : DEV}${pagePath(locale, page)}`,
        onLive,
      };
    }),
  );
}

/** Loads one page, readies it and saves its picture to `file`. */
export async function takeShot(
  tab: ShotTab,
  { page, address, onLive }: Shot,
  file: string,
): Promise<void> {
  // Not 'networkidle': ShyDesk's form keeps a connection open.
  const response = await tab.goto(address, { waitUntil: 'load' });
  if (!response?.ok())
    throw new Error(
      `${address} answered ${String(response?.status() ?? 'nothing')}`,
    );
  // ShyDesk shows "Loading the support form…" first: wait for one of the
  // form's own controls, or its alert, inside its shadow root (a visible one:
  // Turnstile adds a hidden input first, run 51939288075).
  const form = tab.locator('shydesk-support');
  if (page === 'supportTicket') await tab.evaluate(HIDE_TICKET);
  else if ((await form.count()) > 0)
    await form
      .locator('input, textarea, select, [role="alert"]')
      .filter({ visible: true })
      .first()
      .waitFor({ timeout: 30_000 });
  if (await tab.locator('[data-support-failed]').isVisible())
    throw new Error(`${address} shows that the support form could not load`);
  if (!onLive) await tab.evaluate(HIDE_DEV_STRIP);
  await tab.screenshot({ path: file, type: 'png' });
}

/** A page a shot is taken on, closed after. */
export interface ShotPage extends ShotTab {
  close(): Promise<void>;
}

/** The part of a Playwright browser the capture uses. */
export interface ShotBrowser {
  newContext(
    options: BrowserContextOptions,
  ): Promise<{ newPage(): Promise<ShotPage> }>;
  close(): Promise<void>;
}

/** Takes every picture into `out`, the home pages from production and the rest from DEV. */
export async function captureAll(
  launcher: { launch(): Promise<ShotBrowser> },
  pass: string | undefined,
  out: string,
  log: (line: string) => void,
): Promise<void> {
  if (pass === undefined || pass === '')
    throw new Error(
      'DEV_PASS is not set: DEV lets no request through without the dev door’s pass (#1078)',
    );
  const browser = await launcher.launch();
  try {
    const shared = {
      viewport: { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT },
      deviceScaleFactor: 1,
      colorScheme: 'light',
      reducedMotion: 'reduce',
    } as const;
    const live = await browser.newContext(shared);
    const dev = await browser.newContext({
      ...shared,
      storageState: devPassState(new URL(DEV).hostname, pass),
    });
    for (const shot of previewShots()) {
      const tab = await (shot.onLive ? live : dev).newPage();
      await takeShot(
        tab,
        shot,
        join(out, previewImagePath(shot.locale, shot.page)),
      );
      log(`${shot.locale} ${shot.page}: ${shot.address}`);
      await tab.close();
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.main)
  await captureAll(
    (await import('@playwright/test')).chromium,
    process.env['DEV_PASS'],
    OUT,
    console.log,
  );
