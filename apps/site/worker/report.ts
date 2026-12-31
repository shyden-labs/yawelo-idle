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

/** Characters a reader cannot see, dropped before matching. */
const ZERO_WIDTH = /\u200b|\u200c|\u200d|\ufeff/g;

/** NFC, no zero-width characters, straight quotes, one space, trimmed, lower case. */
export function normalise(text: string, locale: string): string {
  return text
    .normalize('NFC')
    .replaceAll(ZERO_WIDTH, '')
    .replaceAll(/[\u2018\u2019]/g, "'")
    .replaceAll(/[\u201c\u201d]/g, '"')
    .replaceAll(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase(locale);
}

/** The fewest non-space characters a string's fixed wording must hold to be matched. */
const MIN_MATCH = 2;

/** Counts the characters of `text` that are not white space. */
function solidLength(text: string): number {
  return Array.from(text.replaceAll(/\s/g, '')).length;
}

/** The keys of the strings the quote matches, in their order. */
export function matchingKeys(
  quote: string,
  strings: readonly PageString[],
  locale: string,
): string[] {
  const needle = normalise(quote, locale);
  const long = Array.from(needle).length >= MIN_MATCH;
  return strings
    .filter((string) => solidLength(string.runs.join('')) >= MIN_MATCH)
    .filter(
      (string) =>
        normalise(string.display, locale) === needle ||
        (long &&
          string.runs.some((run) => normalise(run, locale).includes(needle))),
    )
    .map((string) => string.key);
}

const FORM_TYPE = 'application/x-www-form-urlencoded';

const STATUS: Record<Outcome, number> = {
  sent: 200,
  rejected: 400,
  'not-found': 422,
  failed: 503,
  'form-full': 429,
  'connection-full': 429,
};

/** The media type of a header value, without parameters, in lower case. */
function mediaType(value: string): string {
  return (value.split(';')[0] ?? '').trim().toLowerCase();
}

/** Whether the Accept header lists JSON. */
function wantsJson(request: Request): boolean {
  return (request.headers.get('Accept') ?? '')
    .split(',')
    .some((part) => mediaType(part) === 'application/json');
}

/** Whether `code` is a control character other than TAB and LF. */
function isRefusedControl(code: number): boolean {
  if (code === 0x09 || code === 0x0a) return false;
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

/** Whether a field is short enough and free of refused control characters. */
function fieldIsClean(value: string): boolean {
  if (value.length > MAX_FIELD_UNITS) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (isRefusedControl(value.charCodeAt(index))) return false;
  }
  return true;
}

/** Reads the body, or `null` once it passes MAX_BODY_BYTES. */
async function readCapped(request: Request): Promise<string | null> {
  const reader: ReadableStreamDefaultReader<Uint8Array> | undefined =
    request.body?.getReader();
  if (reader === undefined) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** A response with no body. */
function bare(status: number, headers: HeadersInit = {}): Response {
  return new Response(null, { status, headers });
}

/** Answers one request to `POST /api/report`. */
export async function handleReport(
  request: Request,
  deps: ReportDeps,
): Promise<Response> {
  if (request.method !== 'POST') return bare(405, { Allow: 'POST' });
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return bare(403);
  }
  if (mediaType(request.headers.get('Content-Type') ?? '') !== FORM_TYPE) {
    return bare(415);
  }
  const declared = request.headers.get('Content-Length');
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return bare(413);
  const body = await readCapped(request);
  if (body === null) return bare(413);

  const form = new URLSearchParams(body);
  const json = wantsJson(request);
  const locale = form.get('locale') ?? '';
  const page = form.get('page') ?? '';
  if (!deps.locales.includes(locale) || !deps.pages.includes(page)) {
    return json
      ? Response.json({ outcome: 'rejected' }, { status: 400 })
      : new Response('rejected', {
          status: 400,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
  }
  const answer = (outcome: Outcome): Response =>
    json
      ? Response.json({ outcome }, { status: STATUS[outcome] })
      : bare(303, {
          Location: `${deps.pathOf(page, locale)}#${deps.idStem(page, locale)}-${outcome}`,
        });

  if ((form.get('website') ?? '') !== '') return answer('sent');
  const field = (name: string): string =>
    (form.get(name) ?? '').replaceAll('\r\n', '\n');
  const quote = field('quote');
  const suggestion = field('suggestion');
  const note = field('note');
  if (
    ![quote, suggestion, note].every(fieldIsClean) ||
    normalise(quote, locale) === ''
  ) {
    return answer('rejected');
  }
  const keys = matchingKeys(quote, deps.strings(page, locale), locale);
  if (keys.length === 0) return answer('not-found');
  try {
    return answer(
      await deps.accept({ locale, page, quote, suggestion, note, keys }),
    );
  } catch {
    return answer('failed');
  }
}
