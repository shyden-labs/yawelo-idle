import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Probe } from '../../scripts/verify-dev';
import {
  DEV_MEDIA,
  PROD_MEDIA,
  PROMO,
  type MediaHost,
} from '../../apps/site/src/media';
import {
  builtFolder,
  mediaJudgement,
  mediaProblems,
  notFoundJudgement,
  notFoundProblems,
  pageJudgement,
  pageProblems,
  pastEndJudgement,
  pastEndProblems,
  rangeJudgement,
  rangeProblems,
  reportedCommit,
  robotsJudgement,
  robotsProblems,
  printVerdict,
  privateProblems,
  roadmapJsonProblems,
  roadmapPageProblems,
  verdictLines,
  verifyProd,
  type MediaProbe,
  type MediaSource,
} from '../../scripts/verify-prod';

/**
 * The production verify's judgements (#621 AC5), each fed a constructed
 * answer and a constructed "built" file: no request leaves the process.
 */
const SHA = 'a'.repeat(40);
const RULES = new Map([
  ['content-security-policy', "default-src 'none'"],
  ['x-content-type-options', 'nosniff'],
]);

const page = (body: string, sha = SHA): string =>
  `<!doctype html><html><head><meta name="yawelo-idle-commit" content="${sha}"></head><body>${body}</body></html>`;
const BUILT = page('Yawelo Idle');

const HEADERS = {
  'content-type': 'text/html',
  'content-security-policy': "default-src 'none'",
  'x-content-type-options': 'nosniff',
};
const answer = (
  status: number,
  body: string,
  headers: Record<string, string> = HEADERS,
): Probe => ({ status, headers: new Headers(headers), body });

describe('a holding home page', () => {
  it('passes when it is 200 HTML of this commit, exactly as built, with every header', () => {
    const judged = pageJudgement('/', answer(200, BUILT), BUILT, SHA, RULES);
    expect(judged.problems).toEqual([]);
  });

  it('names a status other than 200, and judges nothing else', () => {
    expect(pageProblems('/', answer(503, BUILT), BUILT, SHA, RULES)).toEqual([
      '/: status 503, expected 200',
    ]);
  });

  it('names another commit, whose page also differs from the build', () => {
    const old = page('Yawelo Idle', 'b'.repeat(40));
    expect(pageProblems('/', answer(200, old), BUILT, SHA, RULES)).toEqual([
      `/: serves commit ${'b'.repeat(40)}, expected ${SHA}`,
      `/: is not the page this commit builds (${String(old.length)} characters served, ${String(BUILT.length)} built)`,
    ]);
  });

  it('names a page that differs from the build', () => {
    const edited = page('Yawelo');
    expect(pageProblems('/', answer(200, edited), BUILT, SHA, RULES)).toEqual([
      `/: is not the page this commit builds (${String(edited.length)} characters served, ${String(BUILT.length)} built)`,
    ]);
  });

  it('names a cookie', () => {
    expect(
      pageProblems(
        '/',
        answer(200, BUILT, { ...HEADERS, 'set-cookie': 'a=b' }),
        BUILT,
        SHA,
        RULES,
      ),
    ).toEqual(['/: sets a cookie']);
  });

  it('names a header that differs from _headers, and one that is missing', () => {
    expect(
      pageProblems(
        '/',
        answer(200, BUILT, {
          'content-type': 'text/html',
          'content-security-policy': '*',
        }),
        BUILT,
        SHA,
        RULES,
      ),
    ).toEqual([
      `/: content-security-policy is "*", expected "default-src 'none'"`,
      '/: x-content-type-options is missing, expected "nosniff"',
    ]);
  });

  it('names an answer that is not HTML', () => {
    expect(
      pageProblems(
        '/',
        answer(200, BUILT, { ...HEADERS, 'content-type': 'text/plain' }),
        BUILT,
        SHA,
        RULES,
      ),
    ).toEqual(['/: content-type text/plain, expected text/html']);
  });

  it('names a noindex header, which would hide production from search', () => {
    expect(
      pageProblems(
        '/',
        answer(200, BUILT, { ...HEADERS, 'x-robots-tag': 'noindex' }),
        BUILT,
        SHA,
        RULES,
      ),
    ).toEqual(['/: X-Robots-Tag noindex']);
  });
});

describe('the holding page’s dev copy (#621 AC8)', () => {
  const DEV_RULES = new Map([
    ...RULES,
    ['x-robots-tag', 'noindex, nofollow, noarchive'],
  ]);
  const devAnswer = answer(200, BUILT, {
    ...HEADERS,
    'x-robots-tag': 'noindex, nofollow, noarchive',
  });

  it('passes a noindex page when the copy is not meant to be indexed', () => {
    const judged = pageJudgement('/', devAnswer, BUILT, SHA, DEV_RULES, false);
    expect(judged.problems).toEqual([]);
  });

  it('names a dev copy that a search engine could index', () => {
    expect(
      pageProblems('/', answer(200, BUILT), BUILT, SHA, DEV_RULES, false),
    ).toEqual([
      '/: x-robots-tag is missing, expected "noindex, nofollow, noarchive"',
    ]);
  });
});

describe('a holding 404 page', () => {
  const NOT_FOUND = page('Page not found');

  it('passes when it is a 404, exactly as built, with the headers', () => {
    const judged = notFoundJudgement(
      '/nope',
      answer(404, NOT_FOUND),
      NOT_FOUND,
      RULES,
    );
    expect(judged.problems).toEqual([]);
  });

  it('names a status other than 404', () => {
    expect(
      notFoundProblems('/nope', answer(200, NOT_FOUND), NOT_FOUND, RULES),
    ).toEqual(['/nope: status 200, expected 404']);
  });

  it('names a 404 that differs from the build', () => {
    expect(
      notFoundProblems('/nope', answer(404, BUILT), NOT_FOUND, RULES),
    ).toEqual([
      `/nope: is not the page this commit builds (${String(BUILT.length)} characters served, ${String(NOT_FOUND.length)} built)`,
    ]);
  });
});

/**
 * The promo media on their R2 host (#713): the tracked file, the host's
 * headers, and a constructed answer. Production's zone rule must add both
 * headers; a host can also require a header to be absent.
 */
const SOURCE: MediaSource = {
  file: 'm.mp4',
  type: 'video/mp4',
  bytes: new Uint8Array([1, 2, 3, 4, 5]),
};
const HOST: MediaHost = {
  origin: 'https://media.example',
  headers: {
    'cross-origin-resource-policy': 'same-site',
    'x-content-type-options': 'nosniff',
  },
};
const URL_ = 'https://media.example/m.mp4';
const SENT = {
  'cross-origin-resource-policy': 'same-site',
  'x-content-type-options': 'nosniff',
};
const mediaAnswer = (
  status: number,
  bytes: readonly number[],
  headers: Record<string, string>,
): MediaProbe => ({
  status,
  headers: new Headers(headers),
  bytes: new Uint8Array(bytes),
});
const WHOLE = {
  'content-type': 'video/mp4',
  'content-length': '5',
  ...SENT,
};
const RANGE = {
  'content-type': 'video/mp4',
  'content-range': 'bytes 0-1/5',
  ...SENT,
};
const PAST_END = { 'content-range': 'bytes */5', ...SENT };
const without = (
  headers: Record<string, string>,
  name: string,
): Record<string, string> =>
  Object.fromEntries(Object.entries(headers).filter(([key]) => key !== name));

describe('a promo media file, asked for whole', () => {
  it('passes when it is 200 of its type, byte for byte the tracked file, with the host’s headers', () => {
    const judged = mediaJudgement(
      URL_,
      mediaAnswer(200, [1, 2, 3, 4, 5], WHOLE),
      SOURCE,
      HOST,
    );
    expect(judged.problems).toEqual([]);
  });

  it('names a status other than 200 and judges nothing after it', () => {
    const judged = mediaJudgement(
      URL_,
      mediaAnswer(404, [], { 'content-type': 'text/plain' }),
      SOURCE,
      HOST,
    );
    expect(judged).toEqual({
      checked: [`${URL_} status`],
      problems: [`${URL_}: status 404, expected 200`],
    });
  });

  it('names the wrong type', () => {
    expect(
      mediaProblems(
        URL_,
        mediaAnswer(200, [1, 2, 3, 4, 5], {
          ...WHOLE,
          'content-type': 'text/html',
        }),
        SOURCE,
        HOST,
      ),
    ).toEqual([`${URL_}: content-type text/html, expected video/mp4`]);
  });

  it('names a size other than the tracked file’s', () => {
    expect(
      mediaProblems(
        URL_,
        mediaAnswer(200, [1, 2, 3, 4, 5], { ...WHOLE, 'content-length': '4' }),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_}: Content-Length 4, expected 5; if the new file is uploaded, the edge may still cache the old one: purge its URL (apps/site/media/README.md, step 4)`,
    ]);
  });

  it('names a file that differs from the tracked one, and how to upload it', () => {
    expect(
      mediaProblems(
        URL_,
        mediaAnswer(200, [1, 2, 3, 4, 6], WHOLE),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_}: differs from apps/site/media/m.mp4; upload it (apps/site/media/README.md)`,
    ]);
  });

  it('names a missing Cross-Origin-Resource-Policy, which would let any site embed it', () => {
    expect(
      mediaProblems(
        URL_,
        mediaAnswer(
          200,
          [1, 2, 3, 4, 5],
          without(WHOLE, 'cross-origin-resource-policy'),
        ),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_}: cross-origin-resource-policy is missing, expected same-site`,
    ]);
  });

  it('names a missing nosniff', () => {
    expect(
      mediaProblems(
        URL_,
        mediaAnswer(
          200,
          [1, 2, 3, 4, 5],
          without(WHOLE, 'x-content-type-options'),
        ),
        SOURCE,
        HOST,
      ),
    ).toEqual([`${URL_}: x-content-type-options is missing, expected nosniff`]);
  });
});

describe('a promo media file, asked for bytes=0-1', () => {
  it('passes when it is 206 of exactly those two bytes, of its type, with the host’s headers', () => {
    const judged = rangeJudgement(
      URL_,
      mediaAnswer(206, [1, 2], RANGE),
      SOURCE,
      HOST,
    );
    expect(judged.problems).toEqual([]);
  });

  it('names a whole-file 200, which a range-less server sends, and judges nothing after it', () => {
    const judged = rangeJudgement(
      URL_,
      mediaAnswer(200, [1, 2, 3, 4, 5], WHOLE),
      SOURCE,
      HOST,
    );
    expect(judged).toEqual({
      checked: [`${URL_} bytes=0-1 status`],
      problems: [`${URL_} bytes=0-1: status 200, expected 206`],
    });
  });

  it('names a Content-Range other than the two bytes of the tracked size', () => {
    expect(
      rangeProblems(
        URL_,
        mediaAnswer(206, [1, 2], { ...RANGE, 'content-range': 'bytes 0-1/6' }),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_} bytes=0-1: Content-Range bytes 0-1/6, expected bytes 0-1/5`,
    ]);
  });

  it('names bytes other than the tracked file’s first two', () => {
    expect(
      rangeProblems(URL_, mediaAnswer(206, [1, 3], RANGE), SOURCE, HOST),
    ).toEqual([
      `${URL_} bytes=0-1: the 2 bytes served are not the first 2 of apps/site/media/m.mp4`,
    ]);
  });

  it('names the wrong type', () => {
    expect(
      rangeProblems(
        URL_,
        mediaAnswer(206, [1, 2], { ...RANGE, 'content-type': 'text/html' }),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_} bytes=0-1: content-type text/html, expected video/mp4`,
    ]);
  });

  it('names a missing header', () => {
    expect(
      rangeProblems(
        URL_,
        mediaAnswer(206, [1, 2], without(RANGE, 'x-content-type-options')),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_} bytes=0-1: x-content-type-options is missing, expected nosniff`,
    ]);
  });
});

describe('a promo media file, asked for a range past its end', () => {
  it('passes when it is 416 naming the tracked size, with the host’s headers', () => {
    const judged = pastEndJudgement(
      URL_,
      mediaAnswer(416, [], PAST_END),
      SOURCE,
      HOST,
    );
    expect(judged.problems).toEqual([]);
  });

  it('names a status other than 416 and judges nothing after it', () => {
    const judged = pastEndJudgement(
      URL_,
      mediaAnswer(200, [1, 2, 3, 4, 5], WHOLE),
      SOURCE,
      HOST,
    );
    expect(judged).toEqual({
      checked: [`${URL_} bytes=5- status`],
      problems: [`${URL_} bytes=5-: status 200, expected 416`],
    });
  });

  it('names a Content-Range other than the tracked size', () => {
    expect(
      pastEndProblems(
        URL_,
        mediaAnswer(416, [], { ...PAST_END, 'content-range': 'bytes */6' }),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_} bytes=5-: Content-Range bytes */6, expected bytes */5`,
    ]);
  });

  it('names a missing header', () => {
    expect(
      pastEndProblems(
        URL_,
        mediaAnswer(416, [], without(PAST_END, 'cross-origin-resource-policy')),
        SOURCE,
        HOST,
      ),
    ).toEqual([
      `${URL_} bytes=5-: cross-origin-resource-policy is missing, expected same-site`,
    ]);
  });

  it('names a missing Content-Range from a host that names the size', () => {
    expect(
      pastEndProblems(URL_, mediaAnswer(416, [], SENT), SOURCE, HOST),
    ).toEqual([`${URL_} bytes=5-: Content-Range missing, expected bytes */5`]);
  });
});

describe('the production robots file', () => {
  const ALLOW = 'User-agent: *\nAllow: /\n';

  it('passes when it is the built robots file', () => {
    const judged = robotsJudgement(answer(200, ALLOW, {}), ALLOW);
    expect(judged.problems).toEqual([]);
  });

  it('names a robots file that differs from the build', () => {
    const block = 'User-agent: *\nDisallow: /\n';
    expect(robotsProblems(answer(200, block, {}), ALLOW)).toEqual([
      `/robots.txt: is not the page this commit builds (${String(block.length)} characters served, ${String(ALLOW.length)} built)`,
    ]);
  });
});

describe('the commit a page reports', () => {
  it('reads the stamp', () => {
    expect(reportedCommit(page(''))).toBe(SHA);
  });

  it('is undefined on a page with no stamp', () => {
    expect(reportedCommit('<html></html>')).toBeUndefined();
  });
});

describe('verdictLines (#715): every line names the environment it checked', () => {
  it('a passing production check names production and its media host', () => {
    expect(verdictLines('production', PROD_MEDIA, [])).toEqual([
      `✓ production serves exactly what this commit builds, in English and Indonesian, with its headers, 404 pages, robots file and promo video from ${PROD_MEDIA.origin}`,
    ]);
  });

  it('a passing dev-copy check names the dev copy and its media host', () => {
    expect(verdictLines('dev copy', DEV_MEDIA, [])).toEqual([
      `✓ the holding page's dev copy serves exactly what this commit builds, in English and Indonesian, with its headers, 404 pages, robots file and promo video from ${DEV_MEDIA.origin}`,
    ]);
  });

  it('a failing production check names production on each problem', () => {
    expect(
      verdictLines('production', PROD_MEDIA, [
        '/ answered 500',
        'robots.txt differs',
      ]),
    ).toEqual([
      '✗ production: / answered 500',
      '✗ production: robots.txt differs',
    ]);
  });

  it('a failing dev-copy check names the dev copy on each problem', () => {
    expect(verdictLines('dev copy', DEV_MEDIA, ['/ answered 500'])).toEqual([
      "✗ the holding page's dev copy: / answered 500",
    ]);
  });
});

describe('printVerdict (#715): from the --dev-copy flag, prints the lines and gives the exit code', () => {
  const recorder = () => {
    const out: string[] = [];
    const err: string[] = [];
    return {
      out,
      err,
      log: (line: string) => out.push(line),
      error: (line: string) => err.push(line),
    };
  };

  it('prints the success line and exits 0 when nothing failed', () => {
    const console = recorder();
    expect(printVerdict(true, [], console)).toBe(0);
    expect(console.out).toEqual(verdictLines('dev copy', DEV_MEDIA, []));
    expect(console.err).toEqual([]);
  });

  it('prints each failure as an error and exits 1', () => {
    const console = recorder();
    expect(printVerdict(false, ['/ answered 500'], console)).toBe(1);
    expect(console.err).toEqual(['✗ production: / answered 500']);
    expect(console.out).toEqual([]);
  });
});

describe('verifyProd, against a stand-in origin and media host (#1078, #1178)', () => {
  const ORIGIN = 'https://holding-origin.example';
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('looks at every page of the origin and at each promo file on the media host, with no extra headers', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'verify-prod-look-'));
    mkdirSync(join(dist, 'id'));
    for (const file of [
      'index.html',
      'id/index.html',
      '404.html',
      'id/404.html',
    ])
      writeFileSync(join(dist, file), BUILT);
    writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    writeFileSync(
      join(dist, '_headers'),
      '/*\n  X-Content-Type-Options: nosniff\n',
    );
    const seen: { url: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      seen.push({
        url,
        headers: { ...(init.headers as Record<string, string>) },
      });
      return Promise.resolve(new Response(BUILT, { status: 200 }));
    });
    await verifyProd(
      ORIGIN,
      SHA,
      pathToFileURL(`${dist}/`),
      { polls: 1, pollMs: 0 },
      false,
      DEV_MEDIA,
    );
    const atOrigin = seen.filter(({ url }) => url.startsWith(ORIGIN));
    expect(atOrigin.map(({ url }) => url.slice(ORIGIN.length))).toEqual([
      '/',
      '/',
      '/id/',
      '/no-such-page',
      '/id/no-such-page',
      '/robots.txt',
    ]);
    expect(atOrigin.map(({ headers }) => headers)).toEqual(
      atOrigin.map(() => ({})),
    );
    const atMedia = seen.filter(({ url }) => url.startsWith(DEV_MEDIA.origin));
    expect(atMedia).toHaveLength(PROMO.length * 3);
  });
});

describe('a live roadmap page on production (#426 AC3)', () => {
  const html = { 'content-type': 'text/html; charset=utf-8' };

  it('passes when it is 200 HTML reporting this commit, with no cookie', () => {
    expect(
      roadmapPageProblems('/roadmap', answer(200, page('board'), html), SHA),
    ).toEqual([]);
  });

  it('names a status other than 200, and judges nothing else', () => {
    expect(
      roadmapPageProblems('/roadmap', answer(404, 'gone', html), SHA),
    ).toEqual(['/roadmap: status 404, expected 200']);
  });

  it('names an answer that is not HTML', () => {
    expect(
      roadmapPageProblems(
        '/id/roadmap',
        answer(200, page('board'), { 'content-type': 'text/plain' }),
        SHA,
      ),
    ).toEqual(['/id/roadmap: content-type text/plain, expected text/html']);
  });

  it('names another commit', () => {
    expect(
      roadmapPageProblems(
        '/roadmap',
        answer(200, page('board', 'b'.repeat(40)), html),
        SHA,
      ),
    ).toEqual([`/roadmap: serves commit ${'b'.repeat(40)}, expected ${SHA}`]);
  });

  it('names a page with no commit stamp', () => {
    expect(
      roadmapPageProblems('/roadmap', answer(200, '<p>board</p>', html), SHA),
    ).toEqual([`/roadmap: serves commit none, expected ${SHA}`]);
  });

  it('names a cookie', () => {
    expect(
      roadmapPageProblems(
        '/roadmap',
        answer(200, page('board'), { ...html, 'set-cookie': 'a=1' }),
        SHA,
      ),
    ).toEqual(['/roadmap: sets a cookie']);
  });
});

describe('the roadmap snapshot on production (#426 AC3)', () => {
  const json = {
    'content-type': 'application/json',
    'cache-control': 'no-store',
  };
  const SNAPSHOT = {
    version: 3,
    readAt: '2026-12-29T00:00:00.000Z',
    items: [],
    progress: {},
  };
  const body = (value: unknown): string => JSON.stringify(value);

  it('passes when it is a 200 no-store JSON snapshot, with no cookie', () => {
    expect(roadmapJsonProblems(answer(200, body(SNAPSHOT), json))).toEqual([]);
  });

  it('names a status other than 200, such as an unread board, and judges nothing else', () => {
    expect(
      roadmapJsonProblems(answer(503, body({ error: 'unreadable' }), json)),
    ).toEqual(['/api/roadmap.json: status 503, expected 200']);
  });

  it('names an answer that is not JSON, and judges nothing after it', () => {
    expect(roadmapJsonProblems(answer(200, '<html>', { ...json }))).toEqual([
      '/api/roadmap.json: is not JSON',
    ]);
  });

  it('names a content-type other than JSON', () => {
    expect(
      roadmapJsonProblems(
        answer(200, body(SNAPSHOT), { ...json, 'content-type': 'text/html' }),
      ),
    ).toEqual([
      '/api/roadmap.json: content-type text/html, expected application/json',
    ]);
  });

  it.each([
    ['version', { ...SNAPSHOT, version: '3' }, 'a number'],
    ['readAt', { ...SNAPSHOT, readAt: 7 }, 'a string'],
    ['items', { ...SNAPSHOT, items: {} }, 'an array'],
    ['progress', { ...SNAPSHOT, progress: null }, 'an object'],
  ])('names a %s that is not %s', (field, snapshot, kind) => {
    expect(roadmapJsonProblems(answer(200, body(snapshot), json))).toEqual([
      `/api/roadmap.json: ${field} is not ${kind}`,
    ]);
  });

  it('names a snapshot that is not an object', () => {
    expect(roadmapJsonProblems(answer(200, body([1]), json))).toEqual([
      '/api/roadmap.json: version is not a number',
      '/api/roadmap.json: readAt is not a string',
      '/api/roadmap.json: items is not an array',
      '/api/roadmap.json: progress is not an object',
    ]);
  });

  it('names a Cache-Control other than no-store, which would let a cache serve an old board', () => {
    expect(
      roadmapJsonProblems(
        answer(200, body(SNAPSHOT), { ...json, 'cache-control': 'max-age=60' }),
      ),
    ).toEqual([
      '/api/roadmap.json: Cache-Control is "max-age=60", expected "no-store"',
    ]);
  });

  it('names a cookie', () => {
    expect(
      roadmapJsonProblems(
        answer(200, body(SNAPSHOT), { ...json, 'set-cookie': 'a=1' }),
      ),
    ).toEqual(['/api/roadmap.json: sets a cookie']);
  });
});

describe('a private path on the public host (#426 AC3, #846)', () => {
  it.each(['/api/roadmap/health', '/api/private/docs'])(
    '%s passes when it is 404 with no cookie',
    (path) => {
      expect(privateProblems(path, answer(404, ''))).toEqual([]);
    },
  );

  it('names a private path that answers', () => {
    expect(privateProblems('/api/roadmap/health', answer(200, '{}'))).toEqual([
      '/api/roadmap/health: status 200, expected 404',
    ]);
  });

  it('names a cookie', () => {
    expect(
      privateProblems(
        '/api/private/docs',
        answer(404, '', { 'set-cookie': 'a=1' }),
      ),
    ).toEqual(['/api/private/docs: sets a cookie']);
  });
});

describe('builtFolder (#426 AC3): the build each run compares against', () => {
  it('a production run reads the production site build', () => {
    expect(builtFolder(false).href).toMatch(/\/apps\/site\/dist-prod\/$/);
  });

  it('a dev-copy run reads the holding page dev copy', () => {
    expect(builtFolder(true).href).toMatch(/\/apps\/site\/dist-holding-dev\/$/);
  });
});

describe('verifyProd on production also checks the roadmap (#426 AC3)', () => {
  const ORIGIN = 'https://prod-origin.example';
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const builtSite = (): string => {
    const dist = mkdtempSync(join(tmpdir(), 'verify-prod-roadmap-'));
    mkdirSync(join(dist, 'id'));
    for (const file of [
      'index.html',
      'id/index.html',
      '404.html',
      'id/404.html',
    ])
      writeFileSync(join(dist, file), BUILT);
    writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\n');
    writeFileSync(
      join(dist, '_headers'),
      '/*\n  X-Content-Type-Options: nosniff\n',
    );
    return dist;
  };

  it('looks at both roadmap pages, the snapshot and both private paths after the holding checks', async () => {
    const dist = builtSite();
    const seen: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      seen.push(url);
      return Promise.resolve(new Response(BUILT, { status: 200 }));
    });
    await verifyProd(
      ORIGIN,
      SHA,
      pathToFileURL(`${dist}/`),
      { polls: 1, pollMs: 0 },
      true,
      PROD_MEDIA,
      true,
    );
    expect(
      seen
        .filter((url) => url.startsWith(ORIGIN))
        .map((url) => url.slice(ORIGIN.length))
        .slice(6),
    ).toEqual([
      '/roadmap',
      '/id/roadmap',
      '/api/roadmap.json',
      '/api/roadmap/health',
      '/api/private/docs',
    ]);
  });

  it('names every roadmap failure it finds, and a request that fails', async () => {
    const dist = builtSite();
    vi.stubGlobal('fetch', (url: string) => {
      if (url === `${ORIGIN}/api/private/docs`)
        return Promise.reject(new Error('connection reset'));
      if (url === `${ORIGIN}/api/roadmap/health`)
        return Promise.resolve(new Response('{}', { status: 200 }));
      if (url === `${ORIGIN}/api/roadmap.json`)
        return Promise.resolve(new Response('{}', { status: 503 }));
      if (url.endsWith('/roadmap'))
        return Promise.resolve(new Response('gone', { status: 404 }));
      return Promise.resolve(
        new Response(BUILT, {
          status: 200,
          headers: { 'X-Content-Type-Options': 'nosniff' },
        }),
      );
    });
    const problems = await verifyProd(
      ORIGIN,
      SHA,
      pathToFileURL(`${dist}/`),
      { polls: 1, pollMs: 0 },
      true,
      PROD_MEDIA,
      true,
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        '/roadmap: status 404, expected 200',
        '/id/roadmap: status 404, expected 200',
        '/api/roadmap.json: status 503, expected 200',
        '/api/roadmap/health: status 200, expected 404',
        '/api/private/docs: request failed: connection reset',
      ]),
    );
  });

  it('a dev-copy run, which has no roadmap, looks at none of its paths', async () => {
    const dist = builtSite();
    const seen: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      seen.push(url);
      return Promise.resolve(new Response(BUILT, { status: 200 }));
    });
    await verifyProd(
      ORIGIN,
      SHA,
      pathToFileURL(`${dist}/`),
      { polls: 1, pollMs: 0 },
      false,
      DEV_MEDIA,
    );
    expect(seen.some((url) => url.includes('roadmap'))).toBe(false);
  });
});
