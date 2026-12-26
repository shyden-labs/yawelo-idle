import { describe, expect, it } from 'vitest';
import {
  DEV,
  previewShots,
  takeShot,
  type Shot,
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
