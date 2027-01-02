// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BEACON_SRC,
  DONT_COUNT_KEY,
  VISIT_COUNTER_META,
  VISIT_COUNTER_PLACEHOLDER,
  countsVisits,
  pageToken,
  setCountsVisits,
  stampVisitCounterToken,
  startVisitCounter,
} from '../src/visit-counter';

/**
 * The "Don't count my visits" choice (#1567 AC2, AC3): kept on this device
 * only, in the browser's own storage shared by the site and the game (one
 * origin, the game under /play/), and read before Cloudflare Web Analytics'
 * beacon is added to a page.
 */

const TOKEN = 'a-public-site-token';

function beacons(doc: Document): HTMLScriptElement[] {
  return [...doc.querySelectorAll<HTMLScriptElement>('script')].filter((s) =>
    s.src.startsWith(BEACON_SRC),
  );
}

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

describe('the choice is kept on this device only (#1567 AC3)', () => {
  it('visits are counted until the visitor switches counting off', () => {
    expect(countsVisits(localStorage)).toBe(true);
  });

  it('switching counting off is stored, and read back as off', () => {
    setCountsVisits(localStorage, false);
    expect(localStorage.getItem(DONT_COUNT_KEY)).toBe('1');
    expect(countsVisits(localStorage)).toBe(false);
  });

  it('switching counting back on clears the stored choice, which restores counting', () => {
    setCountsVisits(localStorage, false);
    setCountsVisits(localStorage, true);
    expect(localStorage.getItem(DONT_COUNT_KEY)).toBeNull();
    expect(countsVisits(localStorage)).toBe(true);
  });

  it('clearing the browser’s storage restores counting', () => {
    setCountsVisits(localStorage, false);
    localStorage.clear();
    expect(countsVisits(localStorage)).toBe(true);
  });

  it('a stored value other than the switch’s own leaves counting on', () => {
    localStorage.setItem(DONT_COUNT_KEY, 'yes');
    expect(countsVisits(localStorage)).toBe(true);
  });

  it('storage the browser refuses to read is treated as no choice made', () => {
    const refusing = {
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    expect(countsVisits(refusing)).toBe(true);
  });
});

describe('the beacon is added only while visits are counted (#1567 AC2)', () => {
  it('adds the beacon once, with the site token, when counting is on', () => {
    expect(startVisitCounter(document, localStorage, TOKEN)).toBe(true);
    const [script, ...more] = beacons(document);
    expect(more).toEqual([]);
    expect(script?.defer).toBe(true);
    expect(JSON.parse(script?.dataset.cfBeacon ?? '')).toEqual({
      token: TOKEN,
    });
  });

  it('adds nothing once the visitor has switched counting off', () => {
    setCountsVisits(localStorage, false);
    expect(startVisitCounter(document, localStorage, TOKEN)).toBe(false);
    expect(beacons(document)).toEqual([]);
  });

  it('adds nothing while no site token is configured, so a build without one stays dark', () => {
    expect(startVisitCounter(document, localStorage, '')).toBe(false);
    expect(beacons(document)).toEqual([]);
  });

  it('a second start on the same page adds no second beacon', () => {
    startVisitCounter(document, localStorage, TOKEN);
    expect(startVisitCounter(document, localStorage, TOKEN)).toBe(false);
    expect(beacons(document)).toHaveLength(1);
  });
});

/** A Cloudflare Web Analytics site token has the shape of 32 hex digits. */
const SITE_TOKEN = '0123456789abcdef0123456789abcdef';

function pageWithMeta(content: string): Document {
  const doc = document.implementation.createHTMLDocument('page');
  const meta = doc.createElement('meta');
  meta.name = VISIT_COUNTER_META;
  meta.content = content;
  doc.head.append(meta);
  return doc;
}

describe('a page reads the site token its build stamped into it (#1567 slice 2)', () => {
  it('reads the stamped token', () => {
    expect(pageToken(pageWithMeta(SITE_TOKEN))).toBe(SITE_TOKEN);
  });

  it('reads no token from a page without the meta', () => {
    expect(pageToken(document.implementation.createHTMLDocument('page'))).toBe(
      '',
    );
  });

  it('reads no token from a page a build left unstamped', () => {
    expect(pageToken(pageWithMeta(VISIT_COUNTER_PLACEHOLDER))).toBe('');
  });

  it('reads no token from a build given none', () => {
    expect(pageToken(pageWithMeta(''))).toBe('');
  });
});

describe('a build stamps its site token into each page (#1567 slice 2)', () => {
  const page = `<meta name="${VISIT_COUNTER_META}" content="${VISIT_COUNTER_PLACEHOLDER}">`;

  it('stamps the token in place of the placeholder', () => {
    expect(stampVisitCounterToken(page, SITE_TOKEN)).toBe(
      `<meta name="${VISIT_COUNTER_META}" content="${SITE_TOKEN}">`,
    );
  });

  it.each([undefined, ''])(
    'stamps an empty token when the build has none (%j), so the page stays dark',
    (token) => {
      expect(stampVisitCounterToken(page, token)).toBe(
        `<meta name="${VISIT_COUNTER_META}" content="">`,
      );
    },
  );

  it('refuses a token that is not 32 hex digits', () => {
    expect(() => stampVisitCounterToken(page, 'not-a-token')).toThrow(
      /YAWELO_VISIT_COUNTER_TOKEN must be 32 hex digits/,
    );
  });

  it.each([
    ['no placeholder', '<p></p>'],
    ['two placeholders', page + page],
  ])('refuses a page carrying %s', (_, html) => {
    expect(() => stampVisitCounterToken(html, SITE_TOKEN)).toThrow(
      /exactly once/,
    );
  });
});
