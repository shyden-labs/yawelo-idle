import { expect, type Page } from '@playwright/test';

/**
 * The roles a player presses or types into. Each control's target is its own
 * box, or, for a form field inside a `<label>`, the label's box, since a press
 * anywhere on the label reaches the field (WCAG 2.2, 2.5.8 Target Size).
 */
const INTERACTIVE_ROLES = [
  'button',
  'link',
  'radio',
  'checkbox',
  'switch',
  'textbox',
  'combobox',
  'listbox',
  'slider',
  'spinbutton',
  'tab',
  'menuitem',
] as const satisfies readonly Parameters<Page['getByRole']>[0][];

/** The phone and tablet sizes #323 AC5 measures at. */
export const TARGET_SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
] as const;

const INTERACTIVE_ELEMENTS =
  'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])';

/**
 * Every control on the screen is at least 44 × 44 CSS px at the phone and
 * tablet sizes (#323 AC5), measured from rendered boxes. The controls are
 * counted at or above `floor`, and the count is checked against the
 * interactive roles in the accessibility tree, so a control the selector
 * misses fails here. The window is resized without a reload, so a screen
 * shown by a timer stays up; the viewport is put back afterwards.
 */
export async function expectTouchTargets(
  page: Page,
  screen: string,
  floor: number,
): Promise<void> {
  const size = page.viewportSize();
  for (const { name, width, height } of TARGET_SIZES) {
    await page.setViewportSize({ width, height });
    const boxes = await page
      .locator(INTERACTIVE_ELEMENTS)
      .evaluateAll((elements) =>
        elements.map((element) => {
          const target = element.closest('label') ?? element;
          const { width: w, height: h } = target.getBoundingClientRect();
          return { w, h };
        }),
      );
    const counts = await Promise.all(
      INTERACTIVE_ROLES.map((role) => page.getByRole(role).count()),
    );
    expect
      .soft(boxes.length, `${screen}'s controls on a ${name}`)
      .toBeGreaterThanOrEqual(floor);
    expect
      .soft(
        boxes.length,
        `${screen}'s controls on a ${name}, against the accessibility tree`,
      )
      .toBe(counts.reduce((sum, count) => sum + count, 0));
    for (const [index, { w, h }] of boxes.entries()) {
      const label = `${screen}'s control ${String(index + 1)} on a ${name}`;
      expect.soft(w, `${label}: width`).toBeGreaterThanOrEqual(44);
      expect.soft(h, `${label}: height`).toBeGreaterThanOrEqual(44);
    }
  }
  if (size !== null) await page.setViewportSize(size);
}
