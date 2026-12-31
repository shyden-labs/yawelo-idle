import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectLegibleText,
  expectNoSidewaysScroll,
  expectTouchTargets,
  TARGET_SIZES,
} from './targets';

/**
 * The game at /play/game/ (#127), which DEV serves and TEST and production
 * do not: its first-launch screen, driven by real clicks, in each colour
 * scheme. The page's own language, `<html lang>`, follows the language the
 * screen speaks at once, so a screen reader reads it in that language
 * (AC1, AC3). The choice is kept, so a reload opens in the language
 * chosen (AC1).
 */

const SCHEMES = ['light', 'dark'] as const;

/** Every console error and page error, from the moment the page opens. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // A failed load names no address in its text, so the address is added.
    const text = message.text();
    errors.push(
      text.startsWith('Failed to load resource')
        ? `${text}: ${message.location().url}`
        : text,
    );
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function expectAxeClean(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${String(nodes.length)}`),
  ).toEqual([]);
}

/**
 * Whether this browser's IndexedDB holds the first-launch choice (the
 * platform's `yawelo-idle` database, `kv` store), read through Playwright's
 * own snapshot of the context's storage, as text (the snapshot's field
 * shares its name with the host's database, which only the platform
 * package may reach, #124).
 */
async function choiceKept(page: Page): Promise<boolean> {
  const snapshot = JSON.stringify(
    await page.context().storageState({ indexedDB: true }),
  );
  return (
    snapshot.includes('"name":"yawelo-idle"') &&
    snapshot.includes('"key":"start-choice"')
  );
}

/**
 * A reload, then the screen shown again: the game mounts after its storage
 * reads, after load (apps/web/src/game.ts), so a picture taken next could
 * otherwise catch a blank page (#1445).
 */
function reloadUntilShown(page: Page, shown: Locator): () => Promise<void> {
  return async () => {
    await page.reload();
    await expect(shown).toBeVisible();
  };
}

/**
 * Every form field is at least 16 px, so iOS Safari does not zoom in when
 * one takes focus (#323 AC7). The fields are counted, and the count is
 * checked against the form roles in the accessibility tree, so a field
 * the selector missed, or no fields at all, fails here.
 */
async function expectFormFieldsAtLeast16px(
  page: Page,
  floor: number,
): Promise<void> {
  const fields = page.locator('input, textarea, select');
  const sizes = await fields.evaluateAll((elements) =>
    elements.map((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    ),
  );
  const roles: readonly Parameters<Page['getByRole']>[0][] = [
    'radio',
    'checkbox',
    'textbox',
    'combobox',
    'listbox',
  ];
  const counts = await Promise.all(
    roles.map((role) => page.getByRole(role, { includeHidden: true }).count()),
  );
  expect
    .soft(sizes.length, 'form fields on the screen')
    .toBeGreaterThanOrEqual(floor);
  expect
    .soft(sizes.length, 'form fields against the accessibility tree')
    .toBe(counts.reduce((sum, count) => sum + count, 0));
  for (const [index, size] of sizes.entries())
    expect
      .soft(size, `form field ${String(index + 1)}'s font size`)
      .toBeGreaterThanOrEqual(16);
}

/**
 * Every control a player taps computes `touch-action: manipulation`, so a
 * rapid double tap on iOS Safari does not zoom the page (#323 AC6). The
 * controls are sanitize.css's list of tappable elements, counted.
 */
async function expectTapsDoNotZoom(page: Page, floor: number): Promise<void> {
  const actions = await page
    .locator(
      'a, area, button, input, label, select, summary, textarea, [tabindex]',
    )
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).touchAction),
    );
  expect
    .soft(actions.length, 'tappable controls on the screen')
    .toBeGreaterThanOrEqual(floor);
  for (const [index, action] of actions.entries())
    expect
      .soft(action, `tappable control ${String(index + 1)}'s touch-action`)
      .toBe('manipulation');
}

/**
 * The first-launch screen against its picture, kept per platform and
 * browser in `pictures/start-screen/<platform>/<browser>/`, as the token
 * sheet's are (#125): same browser, same container, so only antialiasing
 * may differ, a little.
 *
 * On WebKit, Playwright adds an empty `<style>` to the page before every
 * screenshot, to keep animations in step (playwright-core's screenshotter,
 * `syncAnimations`, whatever the options), and the game's Content Security
 * Policy refuses it, as it should (PR #1440's first run: 4 refusals in each
 * WebKit test, none elsewhere). That one refusal, made while a picture is
 * taken, is the test tool's and is dropped; every other error still counts.
 */
const SCREENSHOT_STYLE_REFUSED =
  "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' appears in neither the style-src directive nor the default-src directive of the Content Security Policy.";

async function expectLooksLikeItsPicture(
  page: Page,
  errors: string[],
  projectName: string,
  name: string,
): Promise<void> {
  const before = errors.length;
  await expect
    .soft(page)
    .toHaveScreenshot(
      ['start-screen', process.platform, projectName, `${name}.png`],
      { threshold: 0.1, maxDiffPixelRatio: 0.001 },
    );
  const during = errors.splice(before);
  errors.push(
    ...(projectName === 'webkit'
      ? during.filter((error) => error !== SCREENSHOT_STYLE_REFUSED)
      : during),
  );
}

for (const scheme of SCHEMES) {
  test(`the first-launch screen in ${scheme} mode: a course and a language chosen by click, the page speaking the language shown, the language changed later in Settings and kept, form fields of 16 px or more (#323 AC7), taps that do not zoom (#323 AC6), 44 px targets on a phone and a tablet (#323 AC5), no sideways scroll, looking like its pictures, axe clean (#127), and the play screen passing #323’s harness with its card used by keyboard (#130 AC6)`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme: scheme });
    const errors = collectErrors(page);
    await page.goto('/play/game/');

    const html = page.locator('html');
    const courseQuestion = page.locator('fieldset legend').first();
    // Named: the Settings button is on the screen too (#144).
    const play = page.getByRole('button', {
      name: /^(Start playing|Mulai bermain)$/,
    });

    await expect(courseQuestion).toBeVisible();
    await expect(courseQuestion).toHaveText('What do you want to learn?');
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(play).toBeDisabled();
    await expectAxeClean(page);
    // Two courses and two languages, measured 2026-12-28.
    await expectFormFieldsAtLeast16px(page, 4);
    // Four radios, their four labels and the play button, measured 2026-12-28.
    await expectTapsDoNotZoom(page, 9);
    // Four radios and the play button, measured 2026-12-28.
    await expectTouchTargets(page, 'the first-launch screen', 5);
    await expectNoSidewaysScroll(
      page,
      'the first-launch screen',
      reloadUntilShown(page, courseQuestion),
    );
    // Eight texts, measured on run 52213536472 (#323 AC9).
    await expectLegibleText(
      page,
      'the first-launch screen',
      8,
      reloadUntilShown(page, courseQuestion),
    );
    await expectLooksLikeItsPicture(
      page,
      errors,
      testInfo.project.name,
      `${scheme}-en`,
    );

    // The id-en course: the screen, and the page, turn Indonesian.
    await page.getByLabel('Learn English').click();
    await expect(courseQuestion).toHaveText('Apa yang ingin Anda pelajari?');
    await expect(html).toHaveAttribute('lang', 'id');
    await expect(play).toBeEnabled();
    await expectAxeClean(page);

    // English picked as the game's language: back to English at once.
    await page.getByLabel('English', { exact: true }).click();
    await expect(courseQuestion).toHaveText('What do you want to learn?');
    await expect(html).toHaveAttribute('lang', 'en');

    // Indonesian picked, then play: the choice is kept in this browser.
    await page.getByLabel('Bahasa Indonesia', { exact: true }).click();
    await expect(courseQuestion).toHaveText('Apa yang ingin Anda pelajari?');
    await expect(html).toHaveAttribute('lang', 'id');

    await play.click();
    await expect(play).toBeDisabled();
    await expect(html).toHaveAttribute('lang', 'id');
    await expect.poll(() => choiceKept(page)).toBe(true);
    // The play screen opens on the course's first phrase (#130) once its
    // pack has come. Reloading before then aborts the pack's download,
    // which Firefox and WebKit log as a failed import (run 52575166712).
    const card = page.getByRole('button', {
      name: 'good morning',
      exact: true,
    });
    await expect(card).toBeVisible();

    // The play screen passes #323's harness (#130 AC6): axe clean, taps
    // that do not zoom, 44 px targets, no sideways scroll, and the phrase
    // card inside the first viewport in portrait and landscape.
    await expectAxeClean(page);
    // At least the phrase card; the accessibility tree cross-checks the rest.
    await expectTapsDoNotZoom(page, 1);
    await expectTouchTargets(page, 'the play screen', 1);
    await expectNoSidewaysScroll(page, 'the play screen');
    const opened = page.viewportSize();
    for (const { name, width, height } of TARGET_SIZES) {
      for (const [turn, w, h] of [
        ['portrait', width, height],
        ['landscape', height, width],
      ] as const) {
        await page.setViewportSize({ width: w, height: h });
        const box = await card.boundingBox();
        expect
          .soft(
            box !== null && box.y >= 0 && box.y + box.height <= h,
            `the phrase card inside the first viewport, ${name} ${turn}`,
          )
          .toBe(true);
      }
    }
    if (opened !== null) await page.setViewportSize(opened);

    // Keyboard (#130 AC6): the card is reached by Tab, its focus is seen,
    // its name starts with the phrase, and Enter and Space each tap it,
    // showing the translation.
    const meaning = page.locator('.meaning');
    for (let press = 0; press < 10; press += 1) {
      if (await card.evaluate((button) => button === document.activeElement))
        break;
      await page.keyboard.press('Tab');
    }
    await expect(card).toBeFocused();
    await expect(card).toHaveAccessibleName(/^good morning/);
    const ring = await card.evaluate((button) => {
      const style = getComputedStyle(button);
      return {
        style: style.outlineStyle,
        width: Number.parseFloat(style.outlineWidth),
      };
    });
    expect.soft(ring.style, 'the focused card’s outline').not.toBe('none');
    expect
      .soft(ring.width, 'the focused card’s outline width')
      .toBeGreaterThan(0);
    await expect(meaning).toHaveText('');
    await page.keyboard.press('Enter');
    await expect(meaning).not.toHaveText('');
    // The translation hides 4 s after a tap (REVEAL_MS), then Space.
    await expect(meaning).toHaveText('', { timeout: 10_000 });
    await page.keyboard.press('Space');
    await expect(meaning).not.toHaveText('');

    // A later launch, in this English-speaking browser, opens in the
    // language chosen (AC1).
    await page.reload();
    await expect(courseQuestion).toHaveText('Apa yang ingin Anda pelajari?');
    await expect(html).toHaveAttribute('lang', 'id');
    await expectAxeClean(page);

    // The Indonesian screen, whose words run longer, at every width too.
    await expectNoSidewaysScroll(
      page,
      'the Indonesian first-launch screen',
      reloadUntilShown(page, courseQuestion),
    );
    // Eight texts, measured on run 52213536472 (#323 AC9).
    await expectLegibleText(
      page,
      'the Indonesian first-launch screen',
      8,
      reloadUntilShown(page, courseQuestion),
    );
    await expect(courseQuestion).toHaveText('Apa yang ingin Anda pelajari?');
    await expectLooksLikeItsPicture(
      page,
      errors,
      testInfo.project.name,
      `${scheme}-id`,
    );

    // The language changed later in Settings (AC1): the whole page speaks
    // it at once, without a reload, the dialog staying open (AC3).
    await page.getByRole('button', { name: 'Pengaturan' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('lang', 'id');
    await dialog.getByLabel('English', { exact: true }).click();
    await expect(courseQuestion).toHaveText('What do you want to learn?');
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(dialog).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
    await expectAxeClean(page);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();

    // Kept with the course: a later launch opens in English.
    await page.reload();
    await expect(courseQuestion).toHaveText('What do you want to learn?');
    await expect(html).toHaveAttribute('lang', 'en');
    expect(errors).toEqual([]);
  });
}

/** WCAG 2.2's relative luminance of a computed `rgb()` or `rgba()` colour. */
function luminance(colour: string): number {
  const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
    const c = Number(part) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

for (const scheme of SCHEMES) {
  test(`a course that cannot download in ${scheme} mode: the play screen says so aloud, its Try again is a 44 px target with 3:1 edges, axe clean, and Try again starts the game once the course comes (#1510)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/play/game/');
    await page.getByLabel('Learn Indonesian').click();
    // The connection drops as play starts: the browser goes offline for real,
    // so the course's download fails.
    await page.context().setOffline(true);
    await page.getByRole('button', { name: 'Start playing' }).click();

    const alert = page.getByRole('alert');
    const tryAgain = alert.getByRole('button', { name: 'Try again' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      'The course could not load. Check your connection and try again.',
    );
    await expect(tryAgain).toBeVisible();
    await expectAxeClean(page);
    // Try again and the Settings button, measured 2026-12-30.
    await expectTouchTargets(page, 'the failed-download screen', 1);
    // The button's edge against the page behind it (WCAG 2.2, 1.4.11).
    const edges = await tryAgain.evaluate((button) => ({
      edge: getComputedStyle(button).borderTopColor,
      page: getComputedStyle(document.body).backgroundColor,
    }));
    expect
      .soft(
        contrast(edges.edge, edges.page),
        `edge ${edges.edge} on ${edges.page}`,
      )
      .toBeGreaterThanOrEqual(3);

    // The connection comes back: Try again downloads the course and plays,
    // opening on the Indonesian course's first phrase.
    await page.context().setOffline(false);
    await tryAgain.click();
    await expect(
      page.getByRole('button', { name: 'selamat pagi', exact: true }),
    ).toBeVisible();
    await expect(alert).toBeHidden();
  });
}

for (const scheme of SCHEMES) {
  test(`Settings that cannot download in ${scheme} mode: the game bar says so aloud, its Try again is a 44 px target with 3:1 edges, axe clean, and Try again opens Settings once the connection returns (#1536)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/play/game/');
    const settings = page.getByRole('button', { name: 'Settings' });
    await expect(settings).toBeVisible();
    // The connection drops before Settings is first pressed: the browser goes
    // offline for real, so the dialog's code cannot download.
    await page.context().setOffline(true);
    await settings.click();

    const alert = page.getByRole('alert');
    const tryAgain = alert.getByRole('button', { name: 'Try again' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      'Settings could not open. Check your connection and try again.',
    );
    await expect(tryAgain).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expectAxeClean(page);
    // Try again and the Settings button at least.
    await expectTouchTargets(page, 'the Settings that cannot open', 2);
    // The button's edge against the page behind it (WCAG 2.2, 1.4.11).
    const edges = await tryAgain.evaluate((button) => ({
      edge: getComputedStyle(button).borderTopColor,
      page: getComputedStyle(document.body).backgroundColor,
    }));
    expect
      .soft(
        contrast(edges.edge, edges.page),
        `edge ${edges.edge} on ${edges.page}`,
      )
      .toBeGreaterThanOrEqual(3);

    // The connection comes back: Try again downloads the dialog and opens it.
    await page.context().setOffline(false);
    await tryAgain.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(alert).toBeHidden();
  });
}
