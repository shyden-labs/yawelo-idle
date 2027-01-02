import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { brightness } from './brightness';

/**
 * The built game shell in each engine (#123 AC3, AC5). Every collector here
 * receives events asynchronously over the browser protocol, so each proves
 * it is alive with an event the test makes itself, and asserts absence only
 * after that event has arrived.
 */

const CONSOLE_SENTINEL = 'yawelo-idle smoke: console sentinel';
const ERROR_SENTINEL = 'yawelo-idle smoke: page error sentinel';
/** An address CSP's default-src 'self' refuses; never fetched. */
const FOREIGN_IMAGE = 'https://example.invalid/planted.png';
/** A script from another origin, which script-src refuses (#451 AC2). */
const FOREIGN_SCRIPT = 'https://example.invalid/planted.js';
/**
 * A script on the beacon's own host but outside its path: script-src admits
 * Cloudflare Web Analytics' beacon alone, never the whole host (#451 AC2).
 */
const NEIGHBOUR_SCRIPT = 'https://static.cloudflareinsights.com/planted.js';
/**
 * Cloudflare Web Analytics' real beacon as Cloudflare injects it, with a
 * version after `beacon.min.js/` (#451). It is fetched from Cloudflare, never
 * replaced by a copy (#819): with no token it sets `window.__cfBeacon` and sends nothing.
 * Cloudflare served this version with 200 on 2026-10-31.
 */
const BEACON =
  'https://static.cloudflareinsights.com/beacon.min.js/v8b253dfea2ab4077af8c6f58422dfbfd1689876627854';
/**
 * The beacon's address in Cloudflare's manual snippet, which the page adds
 * itself while the visitor counts (#1567), with the site token its build
 * stamped in. CI builds with a placeholder token of the real shape.
 */
const VISIT_BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const VISIT_TOKEN = process.env.YAWELO_VISIT_COUNTER_TOKEN ?? '';
/** Every address the journey plants; each must be refused. */
const PLANTED = [FOREIGN_IMAGE, FOREIGN_SCRIPT, NEIGHBOUR_SCRIPT] as const;
/** The axe rule an image with no text alternative breaks. */
const PLANTED_AXE_RULE = 'image-alt';
/** The planted image's id, so its finding is told from a real one. */
const PLANTED_AXE_ID = 'planted-axe';

interface Event {
  readonly kind: 'console' | 'pageerror';
  readonly type: string;
  readonly text: string;
  /**
   * Where the browser says it happened: for a resource that failed to load,
   * the resource's own address, so a failure names what failed (#1003).
   */
  readonly url: string;
}

test("the shell: no console or page errors, no axe violations, its Content Security Policy refusing what it should, and Cloudflare's real beacon running (#123, #451, #819)", async ({
  page,
}) => {
  const events: Event[] = [];
  page.on('console', (message) => {
    events.push({
      kind: 'console',
      type: message.type(),
      text: message.text(),
      url: message.location().url,
    });
  });
  page.on('pageerror', (error) => {
    events.push({
      kind: 'pageerror',
      type: 'error',
      text: error.message,
      url: page.url(),
    });
  });
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.defineProperty(window, '__violations', { value: seen });
    document.addEventListener('securitypolicyviolation', (event) => {
      seen.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });

  // No fallback: a run without the build's token fails here naming it.
  expect(VISIT_TOKEN, 'YAWELO_VISIT_COUNTER_TOKEN for the build').toMatch(
    /^[0-9a-f]{32}$/,
  );
  const visitBeacon = page.waitForResponse(VISIT_BEACON, { timeout: 15_000 });
  const response = await page.goto('/play/');
  expect
    .soft(response?.headers()['content-security-policy'])
    .toContain("default-src 'self'");
  const heading = page.getByRole('heading', {
    level: 1,
    name: 'Yawelo Idle',
  });
  await expect(heading).toBeVisible();

  // The visit counter (#1567): the page adds Cloudflare's beacon itself,
  // once, with its build's token, and Cloudflare serves it.
  const counted = await visitBeacon;
  expect.soft(counted.status(), `Cloudflare served ${VISIT_BEACON}`).toBe(200);
  const own = page.locator(`script[src="${VISIT_BEACON}"]`);
  await expect.soft(own).toHaveCount(1);
  await expect
    .soft(own)
    .toHaveAttribute('data-cf-beacon', JSON.stringify({ token: VISIT_TOKEN }));

  // The look (#125): the game's own tokens, dark in either system scheme.
  const look = () =>
    page.evaluate(() => {
      const of = (selector: string) => {
        const element = document.querySelector(selector);
        if (element === null) throw new Error(`the page has no ${selector}`);
        return getComputedStyle(element);
      };
      return {
        scheme: of('html').colorScheme,
        ground: of('body').backgroundColor,
        ink: of('body').color,
        link: of('a').color,
      };
    });
  const SCREEN = {
    scheme: 'dark',
    ground: 'rgb(11, 16, 38)',
    ink: 'rgb(244, 241, 230)',
    link: 'rgb(242, 196, 90)',
  };
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect.soft(await look()).toEqual(SCREEN);
  }
  await page.emulateMedia({ media: 'print' });
  expect.soft(await look()).toEqual({
    scheme: 'light',
    ground: 'rgb(255, 255, 255)',
    ink: 'rgb(26, 26, 26)',
    link: 'rgb(107, 78, 0)',
  });
  await page.emulateMedia({ media: null, colorScheme: null });

  // The keyboard's focus is seen: a gold ring, 11:1 on the ground.
  await page.keyboard.press('Tab');
  expect
    .soft(
      await page.evaluate(() => {
        const focused = document.activeElement;
        if (focused === null) throw new Error('nothing has the focus');
        const { outlineStyle, outlineWidth, outlineColor } =
          getComputedStyle(focused);
        return [focused.tagName, outlineStyle, outlineWidth, outlineColor];
      }),
    )
    .toEqual(['A', 'solid', '3px', 'rgb(242, 196, 90)']);

  // No sideways scroll, from the narrowest phone to a desktop.
  const size = page.viewportSize();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.reload();
    await expect.soft(heading).toBeVisible();
    expect
      .soft(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        `at ${String(width)} px`,
      )
      .toBeLessThanOrEqual(0);
  }
  if (size !== null) await page.setViewportSize(size);

  // No console or page errors. This comes first: the planted address and
  // scripts below make the browser log errors of their own.
  await page.evaluate(
    ([consoleText, errorText]) => {
      console.error(consoleText);
      setTimeout(() => {
        throw new Error(errorText);
      });
    },
    [CONSOLE_SENTINEL, ERROR_SENTINEL] as const,
  );
  await expect
    .poll(() =>
      [CONSOLE_SENTINEL, ERROR_SENTINEL].every((sentinel) =>
        events.some(({ text }) => text.includes(sentinel)),
      ),
    )
    .toBe(true);

  // Errors only: the count is the two sentinels this test raised, so it moves
  // only when something really errs, never because a browser update logs
  // one more harmless line.
  const errors = events.filter(({ type }) => type === 'error');
  const unplanned = errors.filter(
    ({ text }) =>
      !text.includes(CONSOLE_SENTINEL) && !text.includes(ERROR_SENTINEL),
  );
  expect.soft(unplanned).toEqual([]);
  await expect.soft(heading).toBeVisible();

  // No axe violations. A planted violation proves axe ran and reports: an
  // image with no text alternative, inside the page's main landmark. Findings
  // are counted per element, not per rule, so a real image breaking the same
  // rule is still seen; the count is that one planted element whatever axe's
  // version, and any other element is a real finding.
  await page.evaluate((id) => {
    const image = document.createElement('img');
    image.id = id;
    image.src = '/play/';
    document.querySelector('main')?.append(image);
  }, PLANTED_AXE_ID);
  const { violations: axeViolations } = await new AxeBuilder({
    page,
  }).analyze();
  const found = axeViolations.flatMap(({ id, nodes }) =>
    nodes.map(({ target }) => `${id} ${target.join(' ')}`),
  );
  const plantedFinding = `${PLANTED_AXE_RULE} #${PLANTED_AXE_ID}`;
  expect.soft(found).toContain(plantedFinding);
  expect
    .soft(found.filter((finding) => finding !== plantedFinding))
    .toEqual([]);
  await expect.soft(heading).toBeVisible();

  // The Content Security Policy refuses every planted address and nothing else.
  await page.evaluate(
    ([image, scripts]) => {
      const planted = document.createElement('img');
      planted.src = image;
      planted.alt = '';
      document.body.append(planted);
      document.body.append(
        ...scripts.map((src) =>
          Object.assign(document.createElement('script'), { src }),
        ),
      );
    },
    [FOREIGN_IMAGE, [FOREIGN_SCRIPT, NEIGHBOUR_SCRIPT]] as const,
  );
  const violations = (): Promise<string[]> =>
    page.evaluate(
      () => (window as unknown as { __violations: string[] }).__violations,
    );
  await expect
    .poll(async () => {
      const seen = await violations();
      return PLANTED.filter((url) => !seen.some((v) => v.includes(url)));
    })
    .toEqual([]);
  const seen = await violations();
  expect
    .soft(seen.filter((v) => !PLANTED.some((url) => v.includes(url))))
    .toEqual([]);

  // Cloudflare Web Analytics' real beacon.
  const fetched = page.waitForResponse(BEACON);
  await page.evaluate((src) => {
    document.body.append(
      Object.assign(document.createElement('script'), { src }),
    );
  }, BEACON);
  // No fallback: if Cloudflare cannot be reached, the test fails here naming it.
  const beacon = await fetched;
  expect.soft(beacon.status(), `Cloudflare served ${BEACON}`).toBe(200);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __cfBeacon?: { load?: string } }).__cfBeacon
            ?.load,
      ),
    )
    .toBe('single');
  await expect.soft(heading).toBeVisible();

  // The name sits over a motif (#126 AC5): its contrast with the lightest
  // and darkest points of the pattern as painted, the name itself hidden. It
  // comes last: in WebKit, Playwright's picture adds an empty style, which the
  // page's policy refuses aloud.
  const banner = page.locator('header');
  await expect(banner.locator('svg')).toHaveCount(1);
  await heading.evaluate((h1) => {
    h1.style.opacity = '0';
  });
  const painted = await banner.screenshot();
  await heading.evaluate((h1) => {
    h1.style.opacity = '';
  });
  const lights = await brightness(page, painted);
  // Two shades at least: the pattern is drawn, not only its ground.
  expect.soft(lights.lightest - lights.darkest).toBeGreaterThan(0.005);
  const name = await heading.evaluate((h1) => getComputedStyle(h1).color);
  expect.soft(name).toBe('rgb(242, 196, 90)');
  /** The luminance of rgb(242, 196, 90), the name's gold. */
  const GOLD = 0.591;
  expect
    .soft((GOLD + 0.05) / (lights.lightest + 0.05))
    .toBeGreaterThanOrEqual(4.5);
});
