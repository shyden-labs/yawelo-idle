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

/** Stub (#1567 slice 2, red first). */
export function pageToken(_doc: Document): string {
  throw new Error('not yet built');
}

/** Stub (#1567 slice 2, red first). */
export function stampVisitCounterToken(
  _html: string,
  _token: string | undefined,
): string {
  throw new Error('not yet built');
}
