/** Cloudflare Web Analytics' beacon (manual snippet; #1567). */
export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Where the "Don't count my visits" choice is kept on this device. */
export const DONT_COUNT_KEY = 'yawelo:dont-count-visits';

export function countsVisits(_storage: Pick<Storage, 'getItem'>): boolean {
  return false;
}

export function setCountsVisits(
  _storage: Pick<Storage, 'setItem' | 'removeItem'>,
  _on: boolean,
): void {}

export function startVisitCounter(
  _doc: Document,
  _storage: Pick<Storage, 'getItem'>,
  _token: string,
): boolean {
  return false;
}
