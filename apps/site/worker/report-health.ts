/**
 * The translation-report form's health check, `GET /api/report/health`
 * (#855 AC1), the same as shyden.co.uk's (its src/lib/report.ts:691-728,
 * relayed by its session 2026-12-29): 200 `{"ok":true}` or 503
 * `{"ok":false}`, the reason only in a log line, no row written and no
 * content read.
 */

/** The columns the migrations give each table, by name. */
export const REPORT_COLUMNS = [
  'id',
  'received_at',
  'locale',
  'page',
  'quote',
  'keys',
  'suggestion',
  'note',
] as const;
export const COUNT_COLUMNS = ['day', 'counter', 'count'] as const;

/** The fewest characters the counter secret may have. */
export const SECRET_MIN_LENGTH = 32;

/** One column the database reports, with the table it belongs to. */
export interface TableColumn {
  tbl: string;
  name: string;
}

export interface HealthDeps {
  /** Whether the REPORTS database binding exists. */
  hasDatabase: boolean;
  /** The rate-limit setting for this host: on, off, or not valid. */
  limits: 'on' | 'off' | 'invalid';
  /** The counter secret, when one is set. */
  secret: string | undefined;
  /** Both tables' columns, read from SQLite; a throw is a database failure. */
  columns(): Promise<readonly TableColumn[]>;
  /** Writes one line to the log. */
  log(line: string): void;
}

/** Answers one request to `/api/report/health`. */
export async function handleHealth(
  _request: Request,
  _deps: HealthDeps,
): Promise<Response> {
  await Promise.resolve();
  throw new Error('handleHealth: not written yet (#855)');
}
