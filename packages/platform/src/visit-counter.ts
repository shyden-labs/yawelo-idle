/**
 * Cloudflare Web Analytics' cookieless visit counter, and the visitor's
 * "Don't count my visits" switch (#1567; Shyden's answer on #1555 AC2: keep
 * the counter, tell visitors, let them switch it off, the CNIL
 * audience-measurement exemption route recorded on #451).
 *
 * Cloudflare's automatic setup injects the beacon at the edge on every page,
 * which no page can stop for one visitor. So the site is set to Cloudflare's
 * "Enable with JS Snippet installation" and each page adds the beacon itself,
 * only while the visitor counts (developers.cloudflare.com/web-analytics/
 * get-started/ and faq/, read 2027-01-02). Cloudflare allows one snippet per
 * page, so a build is given a site token only once automatic injection is off
 * for its host; without one, nothing is added.
 *
 * The choice stays on this device (AC3): the browser's own storage, which the
 * site and the game share because the game is served under the site's /play/.
 */

/** The beacon's address, as Cloudflare's manual snippet names it. */
export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Where the "Don't count my visits" choice is kept; `'1'` means off. */
export const DONT_COUNT_KEY = 'yawelo:dont-count-visits';

const OFF = '1';

/**
 * Whether this visitor's visits are counted: yes, unless they switched it
 * off. Storage the browser refuses to read holds no choice.
 */
export function countsVisits(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return storage.getItem(DONT_COUNT_KEY) !== OFF;
  } catch {
    return true;
  }
}

/**
 * Stores the visitor's choice. Switching counting back on removes the entry,
 * so the device keeps nothing for a visitor who counts.
 */
export function setCountsVisits(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  on: boolean,
): void {
  if (on) {
    storage.removeItem(DONT_COUNT_KEY);
  } else {
    storage.setItem(DONT_COUNT_KEY, OFF);
  }
}

/**
 * Adds the beacon to `doc` once, with the site's public token, while the
 * visitor counts. Returns whether it added one.
 */
export function startVisitCounter(
  doc: Document,
  storage: Pick<Storage, 'getItem'>,
  token: string,
): boolean {
  if (token === '' || !countsVisits(storage)) return false;
  if (doc.querySelector(`script[src="${BEACON_SRC}"]`)) return false;
  const script = doc.createElement('script');
  script.defer = true;
  script.src = BEACON_SRC;
  script.dataset.cfBeacon = JSON.stringify({ token });
  doc.body.append(script);
  return true;
}

/** The meta element each page carries its build's site token in. */
export const VISIT_COUNTER_META = 'yawelo-visit-counter';

/** What a build replaces with its site token. */
export const VISIT_COUNTER_PLACEHOLDER = '%YAWELO_VISIT_COUNTER_TOKEN%';

/** A Cloudflare Web Analytics site token: 32 hex digits. */
const SITE_TOKEN = /^[0-9a-f]{32}$/;

/**
 * The site token this page's build stamped into it, or `''` when the build
 * had none (or left the placeholder), so the page stays dark.
 */
export function pageToken(doc: Document): string {
  const content =
    doc
      .querySelector<HTMLMetaElement>(`meta[name="${VISIT_COUNTER_META}"]`)
      ?.getAttribute('content') ?? '';
  return SITE_TOKEN.test(content) ? content : '';
}

/**
 * Stamps a build's site token into a page in place of its one placeholder:
 * nothing when the build has none, so no page adds a beacon while
 * Cloudflare still injects its own (one snippet per page). Refuses a token
 * of the wrong shape and a page without exactly one placeholder.
 */
export function stampVisitCounterToken(
  html: string,
  token: string | undefined,
): string {
  const value = token ?? '';
  if (value !== '' && !SITE_TOKEN.test(value)) {
    throw new Error(
      `YAWELO_VISIT_COUNTER_TOKEN must be 32 hex digits, got ${JSON.stringify(value)}`,
    );
  }
  const occurrences = html.split(VISIT_COUNTER_PLACEHOLDER).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `a page must carry ${VISIT_COUNTER_PLACEHOLDER} exactly once, found ${String(occurrences)}`,
    );
  }
  return html.replace(VISIT_COUNTER_PLACEHOLDER, value);
}
