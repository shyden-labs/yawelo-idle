import type { Report } from './report';
import type { CountedOutcome, ReportLimits } from './report-store';

/** The environment the report store reads (#855 AC3). */
export interface ReportEnv {
  readonly REPORTS: D1Database;
  readonly REPORT_COUNTER_SECRET?: string;
  readonly REPORT_DAILY_LIMIT?: string;
  readonly REPORT_CONNECTION_LIMIT?: string;
}

export const DEFAULT_LIMITS: ReportLimits = { total: 0, connection: 0 };

/** Not yet written: the red half of #855 AC3's wiring. */
export function acceptReport(
  _env: ReportEnv,
  _connectingIp: string | null,
  _now: number,
): (report: Report) => Promise<CountedOutcome> {
  return () => Promise.reject(new Error('acceptReport is not written yet'));
}
