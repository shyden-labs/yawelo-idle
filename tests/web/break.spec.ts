import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { t, type UiLocale } from '../../packages/ui/src/i18n/catalogue';
// The Settings dialog's words load with the dialog (#144): this spec names them, so it loads them too.
import '../../packages/ui/src/i18n/settings-strings';
import {
  expectLegibleText,
  expectNoSidewaysScroll,
  expectTouchTargets,
} from './targets';

/**
 * The break reminder in the game at /play/game/ (#1415 AC3; Komdigi AD01):
 * none before an hour in front, then shown, in the language the game opens
 * in, read by a screen reader as an alert dialog named by its message, axe
 * clean, its text at 4.5:1 or more, and dismissed by a real key press on the
 * button the keyboard starts on. An hour passes on Playwright's own clock,
 * installed before the page opens; every press is a real one.
 */

const SCHEMES = ['light', 'dark'] as const;

/** Each language the game opens in, and the browser language that opens it. */
const LOCALES: readonly (readonly [UiLocale, string])[] = [
  ['en', 'en-GB'],
  ['id', 'id-ID'],
];

/** WCAG relative luminance of a computed `rgb(…)` or `rgba(…)` colour. */
function luminance(colour: string): number {
  const [r = 0, g = 0, b = 0] = (colour.match(/[\d.]+/g) ?? []).map(Number);
  const channel = (value: number): number =>
    value / 255 <= 0.04045
      ? value / 255 / 12.92
      : ((value / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/**
 * The message's text colour and the first opaque background behind it, as
 * the browser computes them.
 */
async function colours(
  page: Page,
): Promise<{ readonly text: string; readonly ground: string }> {
  return page.locator('#break-message').evaluate((message) => {
    let at: Element | null = message;
    while (at !== null) {
      const ground = getComputedStyle(at).backgroundColor;
      if (ground !== 'transparent' && !ground.startsWith('rgba(0, 0, 0, 0'))
        return { text: getComputedStyle(message).color, ground };
      at = at.parentElement;
    }
    return {
      text: getComputedStyle(message).color,
      ground: 'rgb(255, 255, 255)',
    };
  });
}

for (const [locale, browserLocale] of LOCALES) {
  test.describe(`in ${locale}`, () => {
    test.use({ locale: browserLocale });

    for (const scheme of SCHEMES) {
      test(`the break reminder in ${scheme} mode, in ${locale}: none before an hour in front, then shown and axe clean with 44 px targets on a phone and a tablet (#323 AC5), and Keep playing by a real key press takes it away (#1415 AC3); switched off in Settings by real clicks, another hour brings none (#144 AC6); Less motion stops the motion tokens at once and after a reload, and Full motion keeps them on a device asking for less (#144 AC2, AC4)`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.clock.install();
        await page.goto('/play/game/');
        await expect(page.locator('#app')).not.toBeEmpty();
        const dialog = page.getByRole('alertdialog');

        await page.clock.fastForward('59:00');
        await expect(dialog).toHaveCount(0);

        await page.clock.fastForward('01:00');
        await expect(dialog).toBeVisible();
        await expect
          .soft(dialog)
          .toHaveAccessibleName(t(locale, 'break.message'));
        await expect.soft(dialog).toHaveAttribute('lang', locale);
        const button = dialog.getByRole('button', {
          name: t(locale, 'break.keepPlaying'),
        });
        await expect(button).toBeFocused();
        // Keep playing, and the first-launch screen's four radios and play
        // button behind it, measured 2026-12-28.
        await expectTouchTargets(page, 'the break reminder', 6);
        // The reminder is shown by a timer, so each size is set without a
        // reload.
        await expectNoSidewaysScroll(page, 'the break reminder');
        // Ten texts, measured on run 52213536472 (#323 AC9).
        await expectLegibleText(page, 'the break reminder', 10);
        await expect(button).toBeFocused();

        const { text, ground } = await colours(page);
        const [lighter, darker] = [luminance(text), luminance(ground)].sort(
          (a, b) => b - a,
        );
        expect
          .soft((lighter ?? 0) + 0.05, `${text} on ${ground}`)
          .toBeGreaterThanOrEqual(4.5 * ((darker ?? 1) + 0.05));
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect
          .soft(
            violations.map(({ id, nodes }) => `${id}: ${String(nodes.length)}`),
          )
          .toEqual([]);

        await page.keyboard.press('Enter');
        await expect(dialog).toHaveCount(0);

        // Switched off in Settings by real clicks (#144 AC6): the reminder
        // above is the control, so another hour in front showing none proves
        // the switch, not a reminder that never comes.
        // Seen first: a click waits with no limit (#476), an expect gives up
        // and names what it missed.
        const open = page.getByRole('button', {
          name: t(locale, 'settings.open'),
        });
        await expect(open).toBeVisible();
        await open.click();
        const settings = page.getByRole('dialog');
        await expect(settings).toBeVisible();
        const reminder = settings.getByRole('checkbox', {
          name: t(locale, 'settings.breakReminder'),
        });
        await expect(reminder).toBeChecked();
        await reminder.click();
        await expect(reminder).not.toBeChecked();
        await settings
          .getByRole('button', { name: t(locale, 'settings.close') })
          .click();
        await expect(settings).toHaveCount(0);

        await page.clock.fastForward('01:01:00');
        await expect(dialog).toHaveCount(0);

        // The Motion row (#144 AC2, AC4), by real clicks: the motion tokens
        // as the browser computes them on <html>, first with the device
        // asking for no reduced motion, then asking for it. Each change
        // applies at once, and the choice survives a reload.
        // In milliseconds: the built stylesheet is minified, so 150ms is
        // served as .15s (measured on run 52759558866).
        const quick = (): Promise<number> =>
          page.evaluate(() => {
            const value = getComputedStyle(document.documentElement)
              .getPropertyValue('--motion-quick')
              .trim();
            const amount = Number.parseFloat(value);
            return Math.round(value.endsWith('ms') ? amount : amount * 1000);
          });
        const motion = (key: 'system' | 'reduce' | 'full') =>
          settings.getByRole('radio', {
            name: t(locale, `settings.motion.${key}`),
          });
        const close = settings.getByRole('button', {
          name: t(locale, 'settings.close'),
        });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await expect.poll(quick).toBe(150);
        await open.click();
        await expect(settings).toBeVisible();
        await expect(motion('system')).toBeChecked();
        await motion('reduce').click();
        await expect(motion('reduce')).toBeChecked();
        await expect.poll(quick).toBe(0);
        await close.click();
        await expect(settings).toHaveCount(0);

        await page.reload();
        await expect(page.locator('#app')).not.toBeEmpty();
        await expect.poll(quick).toBe(0);
        await expect(open).toBeVisible();
        await open.click();
        await expect(settings).toBeVisible();
        await expect(motion('reduce')).toBeChecked();

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await motion('full').click();
        await expect(motion('full')).toBeChecked();
        await expect.poll(quick).toBe(150);
        await motion('system').click();
        await expect(motion('system')).toBeChecked();
        await expect.poll(quick).toBe(0);
      });
    }
  });
}
