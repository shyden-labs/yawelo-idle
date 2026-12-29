import type { TableColumn } from './report-health';
import type { Report } from './report';

/**
 * Where the translation-mistake reports are kept (#855 AC2): the REPORTS D1
 * database, as shyden.co.uk's src/lib/report-store.ts keeps them. Every write
 * runs as one D1 batch, which D1 runs as one SQL transaction.
 */

/** A checked report with the id and time it is stored under. */
export interface StoredReport extends Report {
  /** `crypto.randomUUID()`. */
  id: string;
  /** ISO 8601, UTC, the Worker's clock. */
  receivedAt: string;
}

/** How long a report is kept: one year (shyden.co.uk#1140). */
export const RETENTION_DAYS = 365;

/** The UTC day `RETENTION_DAYS` before `day` (both `YYYY-MM-DD`). */
export function retiredBefore(day: string): string {
  const from = new Date(`${day}T00:00:00.000Z`);
  from.setUTCDate(from.getUTCDate() - RETENTION_DAYS);
  return from.toISOString().slice(0, 10);
}

/** Both report tables' column names, read from SQLite, reports first. */
const COLUMNS =
  "SELECT 'reports' AS tbl, name FROM pragma_table_info('reports') " +
  "UNION ALL SELECT 'report_counts' AS tbl, name FROM pragma_table_info('report_counts')";

/** Deletes every count but today's: the limits count one day at a time. */
const PRUNE = 'DELETE FROM report_counts WHERE day <> ?1';

/** Deletes the reports received before the day `RETENTION_DAYS` back. */
const RETIRE = 'DELETE FROM reports WHERE received_at < ?1';

const INSERT =
  'INSERT INTO reports (id, received_at, locale, page, quote, keys, suggestion, note) ' +
  'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)';

/** Both report tables' column names, read from SQLite. */
export async function tableColumns(db: D1Database): Promise<TableColumn[]> {
  return (await db.prepare(COLUMNS).all<TableColumn>()).results;
}

/**
 * Stores a report with the limits off: today's counts alone are kept, the
 * report is written, and reports older than a year are deleted.
 */
export async function storeUncounted(
  db: D1Database,
  report: StoredReport,
  day: string,
): Promise<'sent'> {
  await db.batch([
    db.prepare(PRUNE).bind(day),
    db
      .prepare(INSERT)
      .bind(
        report.id,
        report.receivedAt,
        report.locale,
        report.page,
        report.quote,
        JSON.stringify(report.keys),
        report.suggestion,
        report.note,
      ),
    db.prepare(RETIRE).bind(retiredBefore(day)),
  ]);
  return 'sent';
}

/** The day's limits: reports in all, and reports from one connection. */
export interface ReportLimits {
  total: number;
  connection: number;
}

/** What a counted write did: stored it, or refused it at a limit. */
export type CountedOutcome = 'sent' | 'form-full' | 'connection-full';

/**
 * Stores a report with the limits on (#855 AC3). Not written yet: its tests
 * come first (red on CI).
 */
export function storeCounted(
  _db: D1Database,
  _report: StoredReport,
  _day: string,
  _limits: ReportLimits,
  _counter: string,
): Promise<CountedOutcome> {
  return Promise.reject(new Error('storeCounted is not written yet'));
}
