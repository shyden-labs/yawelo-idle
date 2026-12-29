/**
 * The translation-report form's endpoint (#855 AC1), the same rules as
 * shyden.co.uk's `POST /api/report` (its src/lib/report.ts, figures relayed by
 * its session 2026-12-29): same origin only, form encoding, a 64 KiB body cap,
 * a honeypot, fields checked by UTF-16 length and for control characters, the
 * quote matched against that page's strings in that locale, and one outcome
 * answered as JSON when asked for, else a 303 back to the form's fragment.
 */

/** Every answer the form can get. */
export type Outcome =
  | 'sent'
  | 'rejected'
  | 'not-found'
  | 'failed'
  | 'form-full'
  | 'connection-full';

/** A checked report, ready to store. */
export interface Report {
  locale: string;
  page: string;
  quote: string;
  suggestion: string;
  note: string;
  /** The catalogue keys the quote matched, never empty. */
  keys: string[];
}

/** One string a page shows: its key, its whole display, its fixed-wording runs. */
export interface PageString {
  key: string;
  display: string;
  /** The text between its placeholders; the whole display when it has none. */
  runs: readonly string[];
}

export interface ReportDeps {
  /** The locales the form takes reports for. */
  locales: readonly string[];
  /** The pages the form takes reports for. */
  pages: readonly string[];
  /** That page's strings in that locale. */
  strings(page: string, locale: string): readonly PageString[];
  /** Where that page lives, and the stem of its form's fragment ids. */
  pathOf(page: string, locale: string): string;
  idStem(page: string, locale: string): string;
  /** Stores the report, or says which limit is full; a throw is `failed`. */
  accept(report: Report): Promise<'sent' | 'form-full' | 'connection-full'>;
}

export const MAX_BODY_BYTES = 65_536;
export const MAX_FIELD_UNITS = 1000;

/** NFC, no zero-width characters, straight quotes, one space, trimmed, lower case. */
export function normalise(_text: string, _locale: string): string {
  throw new Error('normalise: not written yet (#855)');
}

/** The keys of the strings the quote matches, in their order. */
export function matchingKeys(
  _quote: string,
  _strings: readonly PageString[],
  _locale: string,
): string[] {
  throw new Error('matchingKeys: not written yet (#855)');
}

/** Answers one request to `POST /api/report`. */
export async function handleReport(
  _request: Request,
  _deps: ReportDeps,
): Promise<Response> {
  await Promise.resolve();
  throw new Error('handleReport: not written yet (#855)');
}
