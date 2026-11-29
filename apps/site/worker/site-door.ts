/**
 * The dev site Worker's door, for the tests and harnesses that reach dev
 * through it. Kept out of routes.ts so the production site Worker, which
 * imports routes.ts, bundles no dev door (#425 AC9).
 */

import { DOORS } from '../../door/worker/door';

/**
 * The dev site Worker's door, dev.yaweloidle.com (#784, #1013), which shows
 * the site being built (Shyden, 2026-11-28, #1078: "Built site on dev"; the
 * holding page production shows is at the holding Worker's own door).
 */
export const SITE_DOOR = doorTo('yawelo-idle-site-dev');

/** The door that reaches `worker`; a Worker no door reaches is refused. */
export function doorTo(worker: string): string {
  for (const [host, door] of DOORS) if (door.worker === worker) return host;
  throw new Error(`no door reaches ${worker}`);
}
