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

/** Both report tables' column names, read from SQLite. */
export function tableColumns(_db: D1Database): Promise<TableColumn[]> {
  return Promise.reject(new Error('not yet'));
}

/**
 * Stores a report with the limits off: today's counts alone are kept, the
 * report is written, and reports older than a year are deleted.
 */
export function storeUncounted(
  _db: D1Database,
  _report: StoredReport,
  _day: string,
): Promise<'sent'> {
  return Promise.reject(new Error('not yet'));
}
