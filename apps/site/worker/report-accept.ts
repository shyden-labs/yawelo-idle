import type { Report } from './report';
import { connectionOf, counterKey, utcDay } from './report-limits';
import {
  storeCounted,
  type CountedOutcome,
  type ReportLimits,
} from './report-store';

/**
 * The translation-report endpoint's store, wired (#855 AC3; Shyden,
 * 2026-12-30: "hashed per-address count"). Every report is counted against
 * the day's total and its connection's counter, whose key is an HMAC of the
 * day and the connection, so the address itself is never stored.
 */

/** The environment the report store reads. */
export interface ReportEnv {
  readonly REPORTS: D1Database;
  /** The HMAC key of the per-connection counters; absent means refused. */
  readonly REPORT_COUNTER_SECRET?: string;
  /** Reports a day in all, a whole number of at least 1; default 50. */
  readonly REPORT_DAILY_LIMIT?: string;
  /** Reports a day from one connection, a whole number of at least 1; default 5. */
  readonly REPORT_CONNECTION_LIMIT?: string;
}

/** shyden.co.uk's limits (shyden-labs/shyden.co.uk#872), the ticket's defaults. */
export const DEFAULT_LIMITS: ReportLimits = { total: 50, connection: 5 };

const WHOLE = /^[1-9]\d*$/;

/** The limit a variable sets, its default when unset, or a throw naming it. */
function limit(name: string, value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (!WHOLE.test(value)) {
    throw new Error(`${name} must be a whole number of at least 1`);
  }
  return Number(value);
}

/**
 * The `accept` step of `handleReport` for one request: `connectingIp` is its
 * `CF-Connecting-IP` header and `now` the Worker's clock, read when the
 * report is stored, so its day is the day it is counted under. A missing secret, a
 * bad limit or an unreadable address throws, which the form answers as failed.
 */
export function acceptReport(
  env: ReportEnv,
  connectingIp: string | null,
  now: () => number,
): (report: Report) => Promise<CountedOutcome> {
  return async (report) => {
    const secret = env.REPORT_COUNTER_SECRET ?? '';
    if (secret === '') throw new Error('REPORT_COUNTER_SECRET is not set');
    const limits: ReportLimits = {
      total: limit(
        'REPORT_DAILY_LIMIT',
        env.REPORT_DAILY_LIMIT,
        DEFAULT_LIMITS.total,
      ),
      connection: limit(
        'REPORT_CONNECTION_LIMIT',
        env.REPORT_CONNECTION_LIMIT,
        DEFAULT_LIMITS.connection,
      ),
    };
    const connection = connectionOf(connectingIp);
    if (connection === null) {
      throw new Error('the connection address is missing or unreadable');
    }
    const at = now();
    const day = utcDay(at);
    const counter = await counterKey(secret, day, connection);
    const stored = {
      ...report,
      id: crypto.randomUUID(),
      receivedAt: new Date(at).toISOString(),
    };
    return storeCounted(env.REPORTS, stored, day, limits, counter);
  };
}
