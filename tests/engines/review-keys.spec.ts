import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { startReview } from '../../tools/review/server.ts';

/**
 * Ten words reviewed by keyboard alone (#108 AC1, AC6): the real server on a
 * copy of the real course, so each decision is read back from its file.
 */
interface Word {
  readonly id: string;
  readonly target: string;
  readonly review: {
    readonly status: string;
    readonly history: readonly {
      readonly by: string;
      readonly change: string;
    }[];
  };
}

test('the owner reviews ten words without a pointer (#108)', async ({
  page,
}) => {
  const dir = mkdtempSync(join(tmpdir(), 'review-'));
  const file = join(dir, 'en-id.json');
  copyFileSync('packages/content/courses/en-id.json', file);
  const words = (): readonly Word[] =>
    (JSON.parse(readFileSync(file, 'utf8')) as { lexicon: Word[] }).lexicon;
  const server = await startReview({ dir, port: 0 });
  const { port } = server.address() as AddressInfo;
  const before = words();
  const total = String(before.length);
  const alert = page.getByRole('alert');
  const { keyboard } = page;
  /** Waits for the item at this position, its page whole. */
  const onItem = async (at: number): Promise<void> => {
    await expect(
      page.getByText(`${String(at)} of ${total}`, { exact: true }),
    ).toBeVisible();
    await page.waitForLoadState();
  };

  try {
    await page.goto(
      `http://127.0.0.1:${String(port)}/course/en-id?kind=lexicon`,
    );

    await test.step('A approves and the right arrow moves on, eight times', async () => {
      for (let at = 1; at <= 8; at += 1) {
        await onItem(at);
        await keyboard.press('a');
        await expect(page.getByText('operator: Approved.')).toBeVisible();
        await page.waitForLoadState();
        await keyboard.press('ArrowRight');
      }
    });

    await test.step('E opens the editor, where letters are only letters', async () => {
      await onItem(9);
      await keyboard.press('e');
      const editor = page.getByLabel('The item');
      await expect(editor).toBeFocused();
      const text = await editor.inputValue();
      await keyboard.press('ControlOrMeta+a');
      await keyboard.type('are');
      await expect(editor).toHaveValue('are');
      await keyboard.press('Tab');
      await keyboard.press('Enter');
      await expect(alert).toHaveText('The item is not a JSON object.');
      await expect(editor).toHaveValue('are');

      await editor.focus();
      await keyboard.press('ControlOrMeta+a');
      await keyboard.insertText(text);
      await keyboard.press('Tab');
      await keyboard.press('Enter');
      await expect(alert).toHaveText('Nothing was changed.');
      await editor.focus();
      await keyboard.press('Escape');
      await expect(editor).not.toBeFocused();
      await keyboard.press('ArrowRight');
    });

    await test.step('R asks for a reason, then rejects', async () => {
      await onItem(10);
      await keyboard.press('r');
      await expect(page.getByLabel('Reason')).toBeFocused();
      const axe = await new AxeBuilder({ page }).analyze();
      expect.soft(axe.violations).toEqual([]);
      await keyboard.type('Rarely said.');
      await keyboard.press('Enter');
      await expect(
        page.getByText('operator: Rejected: Rarely said.'),
      ).toBeVisible();
      await keyboard.press('ArrowLeft');
      await onItem(9);
    });

    const after = words();
    expect(
      after.slice(0, 10).map(({ review }) => review.history.at(-1)?.change),
    ).toEqual([
      ...Array<string>(8).fill('Approved.'),
      before[8]?.review.history.at(-1)?.change,
      'Rejected: Rarely said.',
    ]);
    expect(after[9]?.review.status).toBe('rejected');
    expect(after.slice(10)).toEqual(before.slice(10));
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
