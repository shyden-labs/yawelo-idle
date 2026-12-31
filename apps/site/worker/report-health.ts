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

const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/** Whether a table's columns are exactly the migration's, by name. */
function sameColumns(
  columns: readonly TableColumn[],
  table: string,
  want: readonly string[],
): boolean {
  const names = columns.filter((c) => c.tbl === table).map((c) => c.name);
  return names.length === want.length && want.every((n) => names.includes(n));
}

/** The first reason the store is unhealthy, or `null` when it is healthy. */
async function failure(deps: HealthDeps): Promise<string | null> {
  if (!deps.hasDatabase) return 'binding-missing';
  if (deps.limits === 'invalid') return 'limits-invalid';
  if (deps.limits === 'on' && (deps.secret ?? '').length < SECRET_MIN_LENGTH) {
    return 'secret-missing';
  }
  let columns: readonly TableColumn[];
  try {
    columns = await deps.columns();
  } catch {
    return 'database';
  }
  if (!sameColumns(columns, 'reports', REPORT_COLUMNS)) {
    return 'the reports table does not match the migration';
  }
  if (!sameColumns(columns, 'report_counts', COUNT_COLUMNS)) {
    return 'the report_counts table does not match the migration';
  }
  return null;
}

/** Answers one request to `/api/report/health`. */
export async function handleHealth(
  request: Request,
  deps: HealthDeps,
): Promise<Response> {
  if (request.method !== 'GET') {
    return new Response(null, {
      status: 405,
      headers: { ...HEADERS, Allow: 'GET' },
    });
  }
  const reason = await failure(deps);
  if (reason !== null) deps.log(`report health: ${reason}`);
  return new Response(JSON.stringify({ ok: reason === null }), {
    status: reason === null ? 200 : 503,
    headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
