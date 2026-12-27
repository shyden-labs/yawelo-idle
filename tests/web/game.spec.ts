import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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
    if (message.type() === 'error') errors.push(message.text());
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

for (const scheme of SCHEMES) {
  test(`the first-launch screen in ${scheme} mode: a course and a language chosen by click, the page speaking the language shown, axe clean (#127)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const errors = collectErrors(page);
    await page.goto('/play/game/');

    const html = page.locator('html');
    const courseQuestion = page.locator('fieldset legend').first();
    const play = page.getByRole('button');

    await expect(courseQuestion).toBeVisible();
    await expect(courseQuestion).toHaveText('What do you want to learn?');
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(play).toBeDisabled();
    await expectAxeClean(page);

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

    // A later launch, in this English-speaking browser, opens in the
    // language chosen (AC1).
    await page.reload();
    await expect(courseQuestion).toHaveText('Apa yang ingin Anda pelajari?');
    await expect(html).toHaveAttribute('lang', 'id');
    await expectAxeClean(page);
    expect(errors).toEqual([]);
  });
}
