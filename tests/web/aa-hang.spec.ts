import { test } from '@playwright/test';

// Scratch for #1484 AC2, never merged: a test made to hang, so the CI step's
// limit kills it and the log must name it and its step.
test('a test made to hang (#1484 scratch, never merge)', async ({ page }) => {
  await page.goto('/');
  await test.step('waits for a control that never appears', async () => {
    await page.getByRole('button', { name: 'never there (#1484)' }).click();
  });
});
