import { describe, expect, it } from 'vitest';
import {
  handleReport,
  matchingKeys,
  MAX_BODY_BYTES,
  normalise,
  type PageString,
  type Report,
  type ReportDeps,
} from './report';

/**
 * The translation-report endpoint (#855 AC1), held to shyden.co.uk's rules
 * as its session read them from its src/lib/report.ts on 2026-12-29.
 */
const ORIGIN = 'https://dev.yaweloidle.com';
const URL_ = `${ORIGIN}/api/report`;

const STRINGS: readonly PageString[] = [
  {
    key: 'hero.title',
    display: 'Belajar sambil bermain',
    runs: ['Belajar sambil bermain'],
  },
  {
    key: 'hero.count',
    display: '{n} pemain menunggu',
    runs: [' pemain menunggu'],
  },
  { key: 'hero.mark', display: '{a}·{b}', runs: ['·'] },
  { key: 'hero.quote', display: '“Ayo” katanya', runs: ['“Ayo” katanya'] },
];

function deps(
  stored: Report[] = [],
  answer: ReportDeps['accept'] = () => Promise.resolve('sent'),
): ReportDeps {
  return {
    locales: ['id'],
    pages: ['home', 'apiDocs'],
    strings: (page, locale) =>
      page === 'home' && locale === 'id' ? STRINGS : [],
    pathOf: (page, locale) => `/${locale}/${page === 'home' ? '' : page}`,
    idStem: (page, locale) => `report-${locale}-${page}`,
    accept: (report) => {
      stored.push(report);
      return answer(report);
    },
  };
}

const FIELDS = { locale: 'id', page: 'home', quote: 'Belajar sambil bermain' };

function post(
  fields: Record<string, string> = FIELDS,
  init: {
    origin?: string | null;
    type?: string;
    accept?: string;
    body?: string;
    length?: string;
  } = {},
): Request {
  const headers = new Headers();
  const origin = init.origin === undefined ? ORIGIN : init.origin;
  if (origin !== null) headers.set('Origin', origin);
  headers.set('Content-Type', init.type ?? 'application/x-www-form-urlencoded');
  if (init.accept !== undefined) headers.set('Accept', init.accept);
  if (init.length !== undefined) headers.set('Content-Length', init.length);
  return new Request(URL_, {
    method: 'POST',
    headers,
    body: init.body ?? new URLSearchParams(fields).toString(),
  });
}

const JSON_ = { accept: 'application/json' };

async function outcome(response: Response): Promise<unknown> {
  return response.json();
}

describe('handleReport: the request', () => {
  it.each([['GET'], ['PUT'], ['DELETE']])(
    'answers %s with 405 and Allow: POST',
    async (method) => {
      const response = await handleReport(
        new Request(URL_, { method, headers: { Origin: ORIGIN } }),
        deps(),
      );
      expect(response.status).toBe(405);
      expect(response.headers.get('Allow')).toBe('POST');
    },
  );

  it.each([
    ['missing', null],
    ['another site', 'https://evil.example'],
    ['another port', `${ORIGIN}:8443`],
    ['plain http', 'http://dev.yaweloidle.com'],
  ])('refuses an Origin that is %s with a bare 403', async (_why, origin) => {
    const response = await handleReport(post(FIELDS, { origin }), deps());
    expect(response.status).toBe(403);
    expect(await response.text()).toBe('');
  });

  it('checks the Origin before the body type', async () => {
    const response = await handleReport(
      post(FIELDS, { origin: null, type: 'text/plain' }),
      deps(),
    );
    expect(response.status).toBe(403);
  });

  it.each([
    ['text/plain'],
    ['application/json'],
    ['multipart/form-data; boundary=x'],
  ])('refuses the body type %s with a bare 415', async (type) => {
    const response = await handleReport(post(FIELDS, { type }), deps());
    expect(response.status).toBe(415);
    expect(await response.text()).toBe('');
  });

  it('takes the form type in any case, with parameters', async () => {
    const response = await handleReport(
      post(FIELDS, {
        type: 'Application/X-WWW-Form-Urlencoded; charset=UTF-8',
        ...JSON_,
      }),
      deps(),
    );
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
  });

  it('refuses a Content-Length over 64 KiB with a bare 413', async () => {
    const response = await handleReport(
      post(FIELDS, { length: String(MAX_BODY_BYTES + 1) }),
      deps(),
    );
    expect(response.status).toBe(413);
    expect(await response.text()).toBe('');
  });

  it('refuses a body longer than 64 KiB read without a Content-Length with 413', async () => {
    const body = new URLSearchParams({
      ...FIELDS,
      note: 'a'.repeat(MAX_BODY_BYTES),
    }).toString();
    const stream = new Blob([body]).stream();
    const request = new Request(URL_, {
      method: 'POST',
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    const response = await handleReport(request, deps());
    expect(response.status).toBe(413);
  });

  it('refuses a streamed body one byte over 64 KiB with 413', async () => {
    const base = new URLSearchParams(FIELDS).toString() + '&note=';
    const body = base + 'a'.repeat(MAX_BODY_BYTES + 1 - base.length);
    expect(new TextEncoder().encode(body).length).toBe(MAX_BODY_BYTES + 1);
    const request = new Request(URL_, {
      method: 'POST',
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new Blob([body]).stream(),
      duplex: 'half',
    } as RequestInit);
    const response = await handleReport(request, deps());
    expect(response.status).toBe(413);
  });

  it('takes a body of exactly 64 KiB', async () => {
    const base = new URLSearchParams(FIELDS).toString() + '&website=';
    const body = base + 'a'.repeat(MAX_BODY_BYTES - base.length);
    expect(new TextEncoder().encode(body).length).toBe(MAX_BODY_BYTES);
    const response = await handleReport(
      post(FIELDS, { body, ...JSON_ }),
      deps(),
    );
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
  });
});

describe('handleReport: the fields', () => {
  it('stores a matched report with its keys and answers sent (200)', async () => {
    const stored: Report[] = [];
    const response = await handleReport(
      post(
        {
          ...FIELDS,
          suggestion: 'Belajar dengan bermain',
          note: 'reads stiffly',
        },
        JSON_,
      ),
      deps(stored),
    );
    expect(response.status).toBe(200);
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
    expect(stored).toEqual([
      {
        locale: 'id',
        page: 'home',
        quote: 'Belajar sambil bermain',
        suggestion: 'Belajar dengan bermain',
        note: 'reads stiffly',
        keys: ['hero.title'],
      },
    ]);
  });

  it('answers a filled honeypot as sent and stores nothing', async () => {
    const stored: Report[] = [];
    const response = await handleReport(
      post({ ...FIELDS, website: 'spam.example' }, JSON_),
      deps(stored),
    );
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
    expect(stored).toEqual([]);
  });

  it.each([
    ['an unknown locale (JSON)', { ...FIELDS, locale: 'en' }],
    ['an unknown page (JSON)', { ...FIELDS, page: 'nowhere' }],
    ['no locale (JSON)', { page: 'home', quote: 'x' }],
  ])('answers %s with 400 rejected', async (_why, fields) => {
    const response = await handleReport(post(fields, JSON_), deps());
    expect(response.status).toBe(400);
    expect(await outcome(response)).toEqual({ outcome: 'rejected' });
  });

  // No page to send the browser back to, so no redirect: a plain-text 400
  // the private spec can document (#855 AC6).
  it('answers an unknown page without JSON with a plain-text 400, no redirect', async () => {
    const response = await handleReport(
      post({ ...FIELDS, page: 'nowhere' }),
      deps(),
    );
    expect(response.status).toBe(400);
    expect(response.headers.get('Location')).toBeNull();
    expect(response.headers.get('Content-Type')).toBe(
      'text/plain; charset=utf-8',
    );
    expect(await response.text()).toBe('rejected');
  });

  it.each([
    ['an empty quote', { ...FIELDS, quote: '' }],
    ['no quote', { locale: 'id', page: 'home' }],
    ['a quote of 1001 units', { ...FIELDS, quote: 'a'.repeat(1001) }],
    ['a quote only of spaces', { ...FIELDS, quote: '   ' }],
    [
      'a quote only of zero-width characters',
      { ...FIELDS, quote: '\u200b\u200d' },
    ],
    ['a suggestion of 1001 units', { ...FIELDS, suggestion: 'a'.repeat(1001) }],
    ['a note of 1001 units', { ...FIELDS, note: 'a'.repeat(1001) }],
    ['a note of 501 emoji (1002 units)', { ...FIELDS, note: '😀'.repeat(501) }],
    ['a NUL in the quote', { ...FIELDS, quote: 'Belajar\u0000' }],
    ['an escape in the note', { ...FIELDS, note: 'a\u001bb' }],
    ['a DEL in the suggestion', { ...FIELDS, suggestion: 'a\u007fb' }],
    ['a C1 control in the note', { ...FIELDS, note: 'a\u009fb' }],
    ['a lone CR in the note', { ...FIELDS, note: 'a\rb' }],
  ])('rejects %s (400)', async (_why, fields) => {
    const stored: Report[] = [];
    const response = await handleReport(post(fields, JSON_), deps(stored));
    expect(response.status).toBe(400);
    expect(await outcome(response)).toEqual({ outcome: 'rejected' });
    expect(stored).toEqual([]);
  });

  it.each([
    ['a note of exactly 1000 units', { ...FIELDS, note: 'a'.repeat(1000) }],
    ['a note of 500 emoji (1000 units)', { ...FIELDS, note: '😀'.repeat(500) }],
    ['a tab and a line feed in the note', { ...FIELDS, note: 'a\tb\nc' }],
    ['a U+00A0 in the note', { ...FIELDS, note: 'a\u00a0b' }],
  ])('takes %s', async (_why, fields) => {
    const response = await handleReport(post(fields, JSON_), deps());
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
  });

  it('turns CRLF into LF before storing, and trims nothing', async () => {
    const stored: Report[] = [];
    await handleReport(
      post({ ...FIELDS, note: ' one\r\ntwo ' }, JSON_),
      deps(stored),
    );
    expect(stored[0]?.note).toBe(' one\ntwo ');
  });

  it('counts a CRLF as one unit once it is LF', async () => {
    const note = 'a'.repeat(998) + '\r\n';
    const response = await handleReport(
      post({ ...FIELDS, note }, JSON_),
      deps(),
    );
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
  });

  it('answers a quote the page does not show with 422 not-found, storing nothing', async () => {
    const stored: Report[] = [];
    const response = await handleReport(
      post({ ...FIELDS, quote: 'Tidak ada di halaman' }, JSON_),
      deps(stored),
    );
    expect(response.status).toBe(422);
    expect(await outcome(response)).toEqual({ outcome: 'not-found' });
    expect(stored).toEqual([]);
  });
});

describe('handleReport: the answer', () => {
  it.each([
    ['form-full', 429],
    ['connection-full', 429],
  ] as const)('answers a full %s limit with %i', async (full, status) => {
    const response = await handleReport(
      post(FIELDS, JSON_),
      deps([], () => Promise.resolve(full)),
    );
    expect(response.status).toBe(status);
    expect(await outcome(response)).toEqual({ outcome: full });
  });

  it('answers a store that throws with 503 failed', async () => {
    const response = await handleReport(
      post(FIELDS, JSON_),
      deps([], () => Promise.reject(new Error('D1 down'))),
    );
    expect(response.status).toBe(503);
    expect(await outcome(response)).toEqual({ outcome: 'failed' });
  });

  it('answers JSON when Accept lists application/json among others', async () => {
    const response = await handleReport(
      post(FIELDS, { accept: 'text/html, application/json;q=0.9' }),
      deps(),
    );
    expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
    expect(await outcome(response)).toEqual({ outcome: 'sent' });
  });

  it.each([
    ['sent', FIELDS],
    ['rejected', { ...FIELDS, quote: '' }],
    ['not-found', { ...FIELDS, quote: 'Tidak ada' }],
  ])(
    'sends a form post back to the form with 303 and the %s fragment',
    async (name, fields) => {
      const response = await handleReport(post(fields), deps());
      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe(
        `/id/#report-id-home-${name}`,
      );
    },
  );
});

describe('normalise', () => {
  it.each([
    ['NFC', 'e\u0301', 'é'],
    ['zero-width characters dropped', 'a\u200bb\u200cc\u200dd\ufeffe', 'abcde'],
    ['curly single quotes folded', '‘a’', "'a'"],
    ['curly double quotes folded', '“a”', '"a"'],
    ['runs of space collapsed', 'a \t\n b', 'a b'],
    ['ends trimmed', '  a  ', 'a'],
    ['lower case', 'ABC', 'abc'],
  ])('%s', (_why, text, want) => {
    expect(normalise(text, 'id')).toBe(want);
  });

  it('lowers case by the locale', () => {
    expect(normalise('I', 'tr')).toBe('ı');
    expect(normalise('I', 'id')).toBe('i');
  });
});

describe('matchingKeys', () => {
  it.each([
    ['the whole display', 'Belajar sambil bermain', ['hero.title']],
    [
      'the display in another case and spacing',
      '  belajar   SAMBIL bermain ',
      ['hero.title'],
    ],
    ['a part of a fixed run', 'sambil', ['hero.title']],
    [
      'a part of the run after a placeholder',
      'pemain menunggu',
      ['hero.count'],
    ],
    ['a two-character part', 'be', ['hero.title']],
    ['curly quotes typed straight', '"Ayo" katanya', ['hero.quote']],
    [
      'the whole display with its placeholder',
      '{n} pemain menunggu',
      ['hero.count'],
    ],
  ])('matches %s', (_why, quote, want) => {
    expect(matchingKeys(quote, STRINGS, 'id')).toEqual(want);
  });

  it.each([
    ['one character', 'b'],
    ['text the page does not show', 'tidak ada'],
    ['a run of a string with under two characters of fixed wording', '·'],
    ['the filled-in number', '12 pemain menunggu'],
    [
      'the whole display of a string with under two characters of fixed wording',
      '{a}·{b}',
    ],
  ])('does not match %s', (_why, quote) => {
    expect(matchingKeys(quote, STRINGS, 'id')).toEqual([]);
  });

  it('lists every string the quote is in', () => {
    expect(matchingKeys('a', STRINGS, 'id')).toEqual([]);
    expect(matchingKeys('ar', STRINGS, 'id')).toEqual(['hero.title']);
    expect(matchingKeys('ai', STRINGS, 'id')).toEqual([
      'hero.title',
      'hero.count',
    ]);
  });
});
