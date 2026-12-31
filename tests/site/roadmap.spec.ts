import { expect, test, type Page } from '@playwright/test';
import type { PublicSnapshot } from '@yawelo-idle/progress';
import { COPY } from '../../apps/site/src/copy';
import { FEATURES, type Milestone } from '../../apps/site/src/roadmap/features';
import { expectedSeason } from '../../apps/site/src/roadmap/season';
import { stages, type Stage } from '../../apps/site/src/roadmap/stages';
import { estimates } from '../../apps/site/src/roadmap/summary';
import { fill, islandName } from '../../apps/site/src/roadmap/voyage';
import { contrast } from '../prod-site/contrast';
import { press } from '../press';

/**
 * The voyage map on dev (#1068, spec §7): the deployed site Worker serving
 * the page and the real board's snapshot. Each journey reads the snapshot
 * first and expects what the page's own model makes of it, so it holds for
 * whatever the board says. Real clicks, taps and key presses only (global
 * real-tests rule); every target runs these journeys unchanged.
 */
const en = COPY.en.map;

async function snapshotOf(page: Page): Promise<PublicSnapshot> {
  const response = await page.request.get('/api/roadmap.json');
  expect(response.status(), 'the roadmap snapshot').toBe(200);
  return (await response.json()) as PublicSnapshot;
}

/** The page, loaded until its islands are drawn, and the stages it draws. */
async function openMap(
  page: Page,
): Promise<{ drawn: Stage[]; snapshot: PublicSnapshot }> {
  const snapshot = await snapshotOf(page);
  await page.goto('/roadmap');
  await expect(page.locator('button[data-island]').first()).toBeVisible();
  return { drawn: stages(snapshot.items), snapshot };
}

const islandButtons = (page: Page) => page.locator('button[data-island]');

const stateText = (stage: Stage): string =>
  stage.state === 'done'
    ? en.done
    : stage.state === 'under way'
      ? fill(en.underWay, { percent: stage.percent })
      : en.notStarted;

const label = (stage: Stage): string =>
  `${islandName(stage, COPY.en.voyage)}, ${stateText(stage)}`;

test('the map as it loads: nine islands named and stated from the snapshot, one bar, the season and its note, nothing of the old page (#1068 AC2, AC3, AC6, AC7)', async ({
  page,
}) => {
  const { drawn, snapshot } = await openMap(page);
  expect.soft(drawn, 'the board has the nine build stages').toHaveLength(9);
  const buttons = islandButtons(page);
  await expect.soft(buttons).toHaveCount(drawn.length);
  for (const [i, stage] of drawn.entries())
    // runtime population: the stages come from the live board's snapshot.
    await expect
      .soft(buttons.nth(i))
      .toHaveAttribute('aria-label', label(stage));

  const both = estimates(snapshot.progress, snapshot.readAt.slice(0, 10));
  const bar = page.locator('progress');
  await expect.soft(bar).toHaveCount(1);
  await expect.soft(bar).toHaveAttribute('value', String(both.tickets.percent));
  await expect
    .soft(page.locator('[data-bar-label]'))
    .toHaveText(fill(en.bar, { percent: both.tickets.percent }));

  const season = expectedSeason(both);
  if (season === null) {
    await expect.soft(page.locator('[data-season]')).toHaveCount(0);
    await expect.soft(page.locator('[data-season-note]')).toHaveCount(0);
  } else {
    await expect.soft(page.locator('[data-season]')).toHaveText(
      fill(season.half === 1 ? en.season1 : en.season2, {
        year: season.year,
      }),
    );
    await expect
      .soft(page.locator('[data-season-note]'))
      .toHaveText(en.seasonNote);
  }

  for (const gone of [
    COPY.en.voyage.summary.heading,
    COPY.en.voyage.summary.shipped,
    COPY.en.voyage.summary.waiting,
    COPY.en.voyage.live,
  ])
    // one scenario: each line of the old page, absent from the new one.
    await expect.soft(page.getByText(gone, { exact: true })).toHaveCount(0);
  await expect.soft(page.locator('svg[aria-hidden="true"]')).not.toHaveCount(0);
});

test('pressing islands: a panel opens with its features, closes by the island, its close button and Escape, one at a time, and at phone width the map scrolls sideways but the page does not (#1068 AC5, AC9)', async ({
  page,
  hasTouch,
}) => {
  const { drawn } = await openMap(page);
  const buttons = islandButtons(page);
  const panel = page.locator('[data-island-panel]');
  const first = drawn[0];
  if (first === undefined) throw new Error('the board has no stage');
  await expect.soft(panel).toHaveCount(0);

  await press(buttons.nth(0), hasTouch);
  await expect.soft(buttons.nth(0)).toHaveAttribute('aria-expanded', 'true');
  await expect.soft(panel).toHaveCount(1);
  await expect
    .soft(panel.locator('h2'))
    .toHaveText(islandName(first, COPY.en.voyage));
  await expect
    .soft(panel.locator('li'))
    .toHaveText([...FEATURES.en[first.milestone as Milestone]]);

  await press(buttons.nth(0), hasTouch);
  await expect.soft(panel).toHaveCount(0);

  await press(buttons.nth(0), hasTouch);
  await press(buttons.nth(1), hasTouch);
  await expect.soft(buttons.nth(0)).toHaveAttribute('aria-expanded', 'false');
  await expect.soft(buttons.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await expect.soft(panel).toHaveCount(1);

  await press(panel.locator('button[data-close]'), hasTouch);
  await expect.soft(panel).toHaveCount(0);

  await press(buttons.nth(2), hasTouch);
  await page.keyboard.press('Escape');
  await expect.soft(panel).toHaveCount(0);

  // Phone width is a step of this journey (2026-11-13): the map's box
  // scrolls sideways, the page never does.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.reload();
  await expect(buttons.first()).toBeVisible();
  const box = page.locator('[data-voyage]');
  const sideways = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect
    .soft(sideways, 'the map box scrolls sideways at 320 px')
    .toBeGreaterThan(0);
  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect
    .soft(pageOverflow, 'the page scrolls sideways at 320 px')
    .toBeLessThanOrEqual(0);
});

test('the keyboard: Tab reaches the first island, Enter opens it, Space closes it, Escape closes another (#1068 AC5)', async ({
  page,
}) => {
  await openMap(page);
  const first = islandButtons(page).first();
  for (let presses = 0; presses < 50; presses += 1) {
    // one scenario: Tab until the first island has focus, at most 50 stops.
    if (await first.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.soft(first).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect.soft(first).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect.soft(page.locator('[data-island-panel]')).toHaveCount(0);
});

test('draws the board the page carries with the live socket refused and the JSON never asked for, saying nothing of loading or failing (#829, #1068, #1104 AC1, AC2)', async ({
  page,
}) => {
  await page.routeWebSocket(/\/api\/roadmap\/live$/, (socket) => {
    void socket.close();
  });
  // The page draws from its own HTML (#1104): it asks for the JSON never.
  // Watched, not intercepted (#813); page.request (snapshotOf) is not the
  // page's, so its read is not counted.
  let fetched = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/roadmap.json') fetched += 1;
  });
  const { drawn } = await openMap(page);
  await expect.soft(islandButtons(page)).toHaveCount(drawn.length);
  await expect.soft(page.locator('[data-updated]')).toBeVisible();
  await expect.soft(page.getByRole('alert')).toHaveCount(0);
  await expect
    .soft(page.locator('body'))
    .not.toContainText('Reading the board…');
  await expect
    .soft(page.locator('body'))
    .not.toContainText('The roadmap could not be read just now.');
  expect.soft(fetched, 'fetches of /api/roadmap.json').toBe(0);
});

/** The colour behind `element`: its own, or the nearest ancestor's that is not clear. */
const groundOf = (locator: ReturnType<Page['locator']>) =>
  locator.evaluate((element) => {
    const clear = 'rgba(0, 0, 0, 0)';
    for (let at: Element | null = element; at !== null; at = at.parentElement) {
      const colour = getComputedStyle(at).backgroundColor;
      if (colour !== clear && colour !== 'transparent') return colour;
    }
    return getComputedStyle(document.documentElement).backgroundColor;
  });

const TEXT_AA = 4.5;

/**
 * The culture cards line (#1320) on The voyage's island and the homecoming
 * line (#1410) on the finale's, in each language and the visitor's light or
 * dark setting (global rule of 2026-11-25: rendered in each mode, contrast
 * measured, WCAG 2.2 SC 1.4.3).
 */
for (const mode of ['light', 'dark'] as const)
  for (const locale of ['en', 'id'] as const)
    test.describe(`the new island lines in ${locale}, ${mode} (#1320, #1410)`, () => {
      test.use({ colorScheme: mode });

      test(`show on their islands with text at 4.5:1 in ${locale}, ${mode}`, async ({
        page,
        hasTouch,
      }) => {
        const snapshot = await snapshotOf(page);
        await page.goto(locale === 'en' ? '/roadmap' : '/id/roadmap');
        await expect(islandButtons(page).first()).toBeVisible();
        const drawn = stages(snapshot.items);
        const panel = page.locator('[data-island-panel]');
        for (const [milestone, words] of [
          [3, 'Gudeg'],
          [6, locale === 'en' ? 'Oleh-oleh' : 'Souvenirs'],
        ] as const) {
          const index = drawn.findIndex(
            (stage) => stage.milestone === milestone,
          );
          expect(
            index,
            `milestone ${String(milestone)} is drawn`,
          ).toBeGreaterThanOrEqual(0);
          await press(islandButtons(page).nth(index), hasTouch);
          const line = panel.locator('li', { hasText: words });
          // Not soft: without the line there is no colour to read, and the
          // read would wait out the step's limit (run 52131026528). The panel
          // draws at the press, so 2 s keeps sixteen failures inside it.
          await expect(line).toHaveText(
            FEATURES[locale][milestone].find((each) => each.includes(words)) ??
              '',
            { timeout: 2000 },
          );
          const colour = await line.evaluate(
            (element) => getComputedStyle(element).color,
          );
          expect
            .soft(
              contrast(colour, await groundOf(line)),
              `milestone ${String(milestone)}'s line against its ground`,
            )
            .toBeGreaterThanOrEqual(TEXT_AA);
          await press(panel.locator('button[data-close]'), hasTouch);
        }
      });
    });
