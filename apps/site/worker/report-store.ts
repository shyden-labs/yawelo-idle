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

/**
 * Deletes the counts of the days before today's: the limits count one day at a
 * time, and a late request for an earlier day never clears a newer day's.
 */
const PRUNE = 'DELETE FROM report_counts WHERE day < ?1';

/** Deletes the reports received before the day `RETENTION_DAYS` back. */
const RETIRE = 'DELETE FROM reports WHERE received_at < ?1';

const INSERT =
  'INSERT INTO reports (id, received_at, locale, page, quote, keys, suggestion, note) ' +
  'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)';

/**
 * Writes the report only while the day's total and the connection's count
 * are both under their limits, so the limit test and the write are one
 * statement; returns the id when it was written.
 */
const INSERT_WITHIN =
  'INSERT INTO reports (id, received_at, locale, page, quote, keys, suggestion, note) ' +
  'SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 ' +
  "WHERE COALESCE((SELECT count FROM report_counts WHERE day = ?9 AND counter = 'all'), 0) < ?10 " +
  'AND COALESCE((SELECT count FROM report_counts WHERE day = ?9 AND counter = ?11), 0) < ?12 ' +
  'RETURNING id';

/** Adds one to a counter for the day, only if the report was written. */
const COUNT =
  'INSERT INTO report_counts (day, counter, count) ' +
  'SELECT ?1, ?2, 1 WHERE EXISTS (SELECT 1 FROM reports WHERE id = ?3) ' +
  'ON CONFLICT (day, counter) DO UPDATE SET count = count + 1';

/** The day's total and the connection's count, after the write. */
const READ =
  "SELECT counter, count FROM report_counts WHERE day = ?1 AND counter IN ('all', ?2)";

/** The report's eight columns, in the order INSERT and INSERT_WITHIN bind them. */
function reportValues(
  report: StoredReport,
): [string, string, string, string, string, string, string, string] {
  return [
    report.id,
    report.receivedAt,
    report.locale,
    report.page,
    report.quote,
    JSON.stringify(report.keys),
    report.suggestion,
    report.note,
  ];
}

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
    db.prepare(INSERT).bind(...reportValues(report)),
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
 * Stores a report with the limits on (#855 AC3), as shyden.co.uk's
 * storeReport does: in one batch, today's counts alone are kept, the report is
 * written only while both counts are under their limits, each count goes up by
 * one only if it was, and reports older than a year are deleted. A refused
 * report is stored and counted nowhere; the day's total says which limit
 * refused it.
 */
export async function storeCounted(
  db: D1Database,
  report: StoredReport,
  day: string,
  limits: ReportLimits,
  counter: string,
): Promise<CountedOutcome> {
  const [, written, , , read] = await db.batch<{
    id?: string;
    counter?: string;
    count?: number;
  }>([
    db.prepare(PRUNE).bind(day),
    db
      .prepare(INSERT_WITHIN)
      .bind(
        ...reportValues(report),
        day,
        limits.total,
        counter,
        limits.connection,
      ),
    db.prepare(COUNT).bind(day, 'all', report.id),
    db.prepare(COUNT).bind(day, counter, report.id),
    db.prepare(READ).bind(day, counter),
    db.prepare(RETIRE).bind(retiredBefore(day)),
  ]);
  if (written?.results.length === 1) return 'sent';
  const total = read?.results.find((row) => row.counter === 'all')?.count ?? 0;
  return total >= limits.total ? 'form-full' : 'connection-full';
}
