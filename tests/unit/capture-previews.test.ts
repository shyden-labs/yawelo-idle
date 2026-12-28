import { describe, expect, it } from 'vitest';
import {
  captureAll,
  DEV,
  previewShots,
  takeShot,
  type Shot,
  type ShotBrowser,
  type ShotLocator,
  type ShotTab,
} from '../../scripts/capture-previews';

/**
 * scripts/capture-previews.ts (#966): which address each picture is taken
 * from, and what a shot does with a page, judged against a stand-in page
 * that records every call. No browser starts here.
 */

interface Page {
  readonly status?: number | null;
  /** How many `shydesk-support` elements the page has. */
  readonly forms?: number;
  readonly failedShown?: boolean;
}

interface Stand {
  readonly tab: ShotTab;
  readonly calls: string[];
}

function standIn(page: Page = {}): Stand {
  const calls: string[] = [];
  const locator = (selector: string): ShotLocator => ({
    count: () =>
      Promise.resolve(selector === 'shydesk-support' ? (page.forms ?? 0) : 0),
    locator: (inner) => locator(`${selector} >> ${inner}`),
    filter: ({ visible }) => locator(`${selector} visible=${String(visible)}`),
    first: () => locator(`${selector} first`),
    waitFor: ({ timeout }) => {
      calls.push(`wait ${selector} ${String(timeout)}`);
      return Promise.resolve();
    },
    isVisible: () =>
      Promise.resolve(
        selector === '[data-support-failed]' && page.failedShown === true,
      ),
  });
  const status = page.status === undefined ? 200 : page.status;
  return {
    calls,
    tab: {
      goto: (url, { waitUntil }) => {
        calls.push(`goto ${url} ${waitUntil}`);
        return Promise.resolve(
          status === null
            ? null
            : { ok: () => status < 400, status: () => status },
        );
      },
      evaluate: (script) => {
        calls.push(
          `evaluate ${script.includes('data-dev-strip') ? 'strip' : 'ticket'}`,
        );
        return Promise.resolve();
      },
      locator,
      screenshot: ({ path, type }) => {
        calls.push(`screenshot ${path} ${type}`);
        return Promise.resolve();
      },
    },
  };
}

const shot = (over: Partial<Shot>): Shot => ({
  locale: 'en',
  page: 'privacy',
  address: `${DEV}/privacy`,
  onLive: false,
  ...over,
});

describe('previewShots', () => {
  it('takes every page in every language once', () => {
    expect(
      previewShots().map(({ locale, page }) => `${locale} ${page}`),
    ).toEqual([
      'en home',
      'id home',
      'en roadmap',
      'id roadmap',
      'en privacy',
      'id privacy',
      'en support',
      'id support',
      'en supportTicket',
      'id supportTicket',
    ]);
  });

  it.each([
    ['en', 'home', 'https://yaweloidle.com/', true],
    ['id', 'home', 'https://yaweloidle.com/id/', true],
    ['en', 'roadmap', 'https://dev.yaweloidle.com/roadmap', false],
    ['id', 'support', 'https://dev.yaweloidle.com/id/support', false],
    [
      'id',
      'supportTicket',
      'https://dev.yaweloidle.com/id/support/ticket',
      false,
    ],
  ] as const)(
    'takes %s %s from %s (from production: %s)',
    (locale, page, address, onLive) => {
      expect(
        previewShots().find(
          (each) => each.locale === locale && each.page === page,
        ),
      ).toEqual({ locale, page, address, onLive });
    },
  );
});

describe('takeShot', () => {
  it('loads a production page and takes it as it is', async () => {
    const { tab, calls } = standIn();
    await takeShot(
      tab,
      shot({ page: 'home', address: 'https://yaweloidle.com/', onLive: true }),
      '/out/a.png',
    );
    expect(calls).toEqual([
      'goto https://yaweloidle.com/ load',
      'screenshot /out/a.png png',
    ]);
  });

  it('hides DEV’s strip on a DEV page before taking it', async () => {
    const { tab, calls } = standIn();
    await takeShot(tab, shot({}), '/out/b.png');
    expect(calls).toEqual([
      `goto ${DEV}/privacy load`,
      'evaluate strip',
      'screenshot /out/b.png png',
    ]);
  });

  it('waits for a visible control of the support form before taking it', async () => {
    const { tab, calls } = standIn({ forms: 1 });
    await takeShot(
      tab,
      shot({ page: 'support', address: `${DEV}/support` }),
      '/out/c.png',
    );
    expect(calls).toEqual([
      `goto ${DEV}/support load`,
      'wait shydesk-support >> input, textarea, select, [role="alert"] visible=true first 30000',
      'evaluate strip',
      'screenshot /out/c.png png',
    ]);
  });

  it('hides the ticket on the ticket page instead of waiting for it', async () => {
    const { tab, calls } = standIn({ forms: 1 });
    await takeShot(
      tab,
      shot({ page: 'supportTicket', address: `${DEV}/support/ticket` }),
      '/out/d.png',
    );
    expect(calls).toEqual([
      `goto ${DEV}/support/ticket load`,
      'evaluate ticket',
      'evaluate strip',
      'screenshot /out/d.png png',
    ]);
  });

  it('refuses a page that answers with an error, naming its status', async () => {
    const { tab, calls } = standIn({ status: 404 });
    await expect(takeShot(tab, shot({}), '/out/e.png')).rejects.toThrow(
      `${DEV}/privacy answered 404`,
    );
    expect(calls.some((call) => call.startsWith('screenshot'))).toBe(false);
  });

  it('refuses a page that answers nothing', async () => {
    const { tab } = standIn({ status: null });
    await expect(takeShot(tab, shot({}), '/out/f.png')).rejects.toThrow(
      `${DEV}/privacy answered nothing`,
    );
  });

  it('refuses a page showing that the support form could not load', async () => {
    const { tab, calls } = standIn({ forms: 1, failedShown: true });
    await expect(
      takeShot(
        tab,
        shot({ page: 'support', address: `${DEV}/support` }),
        '/out/g.png',
      ),
    ).rejects.toThrow(
      `${DEV}/support shows that the support form could not load`,
    );
    expect(calls.some((call) => call.startsWith('screenshot'))).toBe(false);
  });
});

describe('captureAll', () => {
  /** A stand-in browser: each context's pages answer 200 and record their calls. */
  function browser(failOn?: string) {
    const calls: string[] = [];
    const fake: ShotBrowser = {
      newContext: (options) => {
        const cookies =
          options.storageState === undefined ||
          typeof options.storageState === 'string'
            ? []
            : options.storageState.cookies.map(
                (cookie) => `${cookie.name}@${cookie.domain}`,
              );
        const name = cookies.length === 0 ? 'live' : `dev(${cookies.join()})`;
        calls.push(
          `context ${name} ${String(options.viewport?.width)}x${String(options.viewport?.height)}`,
        );
        return Promise.resolve({
          newPage: () => {
            const { tab, calls: tabCalls } = standIn({
              status: failOn === undefined ? 200 : 500,
            });
            return Promise.resolve({
              ...tab,
              goto: (url, options) => {
                calls.push(`${name} goto ${url}`);
                if (failOn !== undefined && url.endsWith(failOn))
                  return tab.goto(url, options);
                return standIn().tab.goto(url, options);
              },
              screenshot: (options) => {
                calls.push(`screenshot ${options.path}`);
                return tab.screenshot(options);
              },
              close: () => {
                calls.push(`close ${String(tabCalls.length)}`);
                return Promise.resolve();
              },
            });
          },
        });
      },
      close: () => {
        calls.push('browser closed');
        return Promise.resolve();
      },
    };
    return {
      calls,
      launcher: {
        launch: () => {
          calls.push('launch');
          return Promise.resolve(fake);
        },
      },
    };
  }

  it.each([undefined, ''])(
    'refuses to start without a DEV pass (%j)',
    async (pass) => {
      const { calls, launcher } = browser();
      await expect(
        captureAll(launcher, pass, '/out', () => undefined),
      ).rejects.toThrow('DEV_PASS is not set');
      expect(calls).toEqual([]);
    },
  );

  it('takes the home pages from production and the rest from DEV with the pass, then closes everything', async () => {
    const { calls, launcher } = browser();
    const logged: string[] = [];
    await captureAll(launcher, 'the-pass', '/out', (line) => logged.push(line));
    expect(calls.slice(0, 3)).toEqual([
      'launch',
      'context live 1200x630',
      'context dev(__Host-devpass@dev.yaweloidle.com) 1200x630',
    ]);
    expect(calls.filter((call) => call.startsWith('screenshot'))).toEqual(
      previewShots().map(
        ({ locale, page }) => `screenshot /out/preview-${locale}-${page}.png`,
      ),
    );
    expect(calls.filter((call) => call.includes(' goto '))).toEqual(
      previewShots().map(
        ({ address, onLive }) =>
          `${onLive ? 'live' : 'dev(__Host-devpass@dev.yaweloidle.com)'} goto ${address}`,
      ),
    );
    expect(calls.filter((call) => call.startsWith('close'))).toHaveLength(10);
    expect(calls.at(-1)).toBe('browser closed');
    expect(logged).toEqual(
      previewShots().map(
        ({ locale, page, address }) => `${locale} ${page}: ${address}`,
      ),
    );
  });

  it('closes the browser when a page fails', async () => {
    const { calls, launcher } = browser('/roadmap');
    await expect(
      captureAll(launcher, 'the-pass', '/out', () => undefined),
    ).rejects.toThrow(`${DEV}/roadmap answered 500`);
    expect(calls.at(-1)).toBe('browser closed');
  });
});
