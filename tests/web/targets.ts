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

type Size = { readonly width: number; readonly height: number };

/** The sizes #323 AC4 measures at, one constant per device class. */
export const PHONE_SIZES: readonly Size[] = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
];
export const TABLET_SIZES: readonly Size[] = [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
  { width: 800, height: 1280 },
  { width: 1024, height: 1366 },
  { width: 1366, height: 1024 },
];
export const STEAM_DECK_SIZES: readonly Size[] = [
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
];
export const LAPTOP_SIZES: readonly Size[] = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
];
export const DESKTOP_AND_TV_SIZES: readonly Size[] = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
];

/**
 * Every width breakpoint in the stylesheets the page was served, read from
 * their media rules: `min-width` and `max-width` in px. A stylesheet whose
 * rules cannot be read fails, never skipped.
 */
async function servedBreakpoints(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const found = new Set<number>();
    const walk = (rules: CSSRuleList): void => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSMediaRule) {
          for (const match of rule.conditionText.matchAll(
            /(?:min|max)-width\s*:\s*([\d.]+)px/g,
          )) {
            found.add(Number(match[1]));
          }
        }
        if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      walk(sheet.cssRules);
    }
    return [...found];
  });
}

/**
 * No sideways scroll and no element's box past either side of the window
 * (#323 AC4), at every size above and at each served breakpoint ±1 px (at
 * 800 px tall). `settle` runs after each resize: a reload and a wait for the
 * screen where the screen survives a reload, nothing where a timer showed it.
 * The sizes measured are counted against a floor; the viewport is put back.
 */
export async function expectNoSidewaysScroll(
  page: Page,
  screen: string,
  settle: () => Promise<void> = async () => {},
): Promise<void> {
  const size = page.viewportSize();
  const breakpoints = (await servedBreakpoints(page)).flatMap((width) => [
    { width: width - 1, height: 800 },
    { width: width + 1, height: 800 },
  ]);
  const sizes = [
    ...PHONE_SIZES,
    ...TABLET_SIZES,
    ...STEAM_DECK_SIZES,
    ...LAPTOP_SIZES,
    ...DESKTOP_AND_TV_SIZES,
    ...breakpoints,
  ];
  expect
    .soft(sizes.length, `${screen}: sizes measured`)
    .toBeGreaterThanOrEqual(21);
  for (const { width, height } of sizes) {
    await page.setViewportSize({ width, height });
    await settle();
    const at = `${screen} at ${String(width)}×${String(height)}`;
    const { overflow, outside } = await page.evaluate(() => {
      const right = window.innerWidth;
      const outsideBoxes: string[] = [];
      for (const element of Array.from(document.body.querySelectorAll('*'))) {
        const box = element.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        if (box.left < -0.5 || box.right > right + 0.5) {
          outsideBoxes.push(
            `${element.tagName.toLowerCase()} ${String(Math.round(box.left))}–${String(Math.round(box.right))}`,
          );
        }
      }
      return {
        overflow: document.documentElement.scrollWidth - right,
        outside: outsideBoxes,
      };
    });
    expect.soft(overflow, `${at}: sideways scroll`).toBeLessThanOrEqual(0);
    expect.soft(outside, `${at}: boxes past the window's sides`).toEqual([]);
  }
  if (size !== null) await page.setViewportSize(size);
  await settle();
}

/**
 * Letters that reach the font's ascender and descender lines, measured
 * together as one text's body height: the measure XAG 101 gives for
 * character height (highest ascender to lowest descender).
 */
const BODY_HEIGHT_PROBE = 'bdfhklgjpqy';

/** The minimum body height at each size #323 AC9 measures at. */
export const LEGIBLE_MINIMUMS = [
  // Valve's Steam Deck Verified minimum, read as body height (the stricter reading).
  { width: 1280, height: 800, minimum: 9 },
  // XAG 101's PC minimum.
  { width: 1920, height: 1080, minimum: 18 },
] as const;

/**
 * The smallest rendered text on the screen is legible (#323 AC9): for every
 * visible element holding text of its own, the body height of its computed
 * font, measured with canvas `measureText`, is at least each size's minimum.
 * The texts are counted at or above `floor`; `settle` runs after each
 * resize, as for `expectNoSidewaysScroll`; the viewport is put back.
 */
export async function expectLegibleText(
  page: Page,
  screen: string,
  floor: number,
  settle: () => Promise<void> = async () => {},
): Promise<void> {
  const size = page.viewportSize();
  for (const { width, height, minimum } of LEGIBLE_MINIMUMS) {
    await page.setViewportSize({ width, height });
    await settle();
    const at = `${screen} at ${String(width)}×${String(height)}`;
    const texts = await page.evaluate((probe) => {
      const context = document.createElement('canvas').getContext('2d');
      if (context === null) throw new Error('no 2d canvas to measure text');
      const found: { text: string; body: number }[] = [];
      for (const element of Array.from(document.body.querySelectorAll('*'))) {
        const own = Array.from(element.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? '')
          .join('')
          .trim();
        if (own === '') continue;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (box.width <= 1 || box.height <= 1 || style.visibility !== 'visible')
          continue;
        context.font =
          style.font === ''
            ? `${style.fontSize} ${style.fontFamily}`
            : style.font;
        const metrics = context.measureText(probe);
        found.push({
          text: own.slice(0, 30),
          body:
            metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
        });
      }
      return found;
    }, BODY_HEIGHT_PROBE);
    console.log(
      `#323 AC9: ${at}: ${String(texts.length)} texts, smallest body ${Math.min(...texts.map((t) => t.body)).toFixed(2)} px`,
    );
    expect
      .soft(texts.length, `${at}: texts measured`)
      .toBeGreaterThanOrEqual(floor);
    for (const { text, body } of texts) {
      expect
        .soft(body, `${at}: "${text}" body height`)
        .toBeGreaterThanOrEqual(minimum);
    }
  }
  if (size !== null) await page.setViewportSize(size);
  await settle();
}
