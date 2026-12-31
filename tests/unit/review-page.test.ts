import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { versionOf } from '../../tools/review/decide.ts';
import {
  decisionReturn,
  respond,
  type Reply,
} from '../../tools/review/page.ts';

/** The review tool's pages (#107): one item at a time, as a player reads it. */
type Json = Record<string, unknown>;
type Pack = Record<string, Json[]>;

const fixture = (): Pack =>
  JSON.parse(
    readFileSync('packages/content/test/fixtures/en-id.min.json', 'utf8'),
  ) as Pack;

const word = (pack: Pack): Json => {
  const [first] = pack.lexicon ?? [];
  if (first === undefined) throw new Error('the fixture has no word');
  return first;
};

/** The fixture with a second word, a draft, so filters have a choice. */
const twoWords = (): Pack => {
  const pack = fixture();
  const first = word(pack);
  const second = {
    ...first,
    id: 'pasar',
    target: 'pasar',
    root: undefined,
    translations: ['market'],
    tags: ['market'],
    review: { ...(first.review as Json), status: 'draft' },
  };
  return { ...pack, lexicon: [first, second] };
};

const open = (url: string, text = JSON.stringify(twoWords())): Reply =>
  respond(url, { names: ['en-id'], read: () => text });

/** The page's words, tags removed, as a reader sees them. */
const seen = ({ body }: Reply): string =>
  body
    .replace(/<(style|title)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');

describe('a motif (#126)', () => {
  const motif = (name: string): string =>
    respond(`/course/${name}?kind=motifs`, {
      names: ['en-id', 'id-en'],
      read: () => JSON.stringify({ ...fixture(), id: name }),
    }).body;

  it("shows the generator's picture", () => {
    expect(motif('en-id')).toContain('<pattern id="motif-kawung-');
  });

  it.each([
    ['en-id', '--gold: #f2c45a;'],
    ['id-en', '--gold: #d4af37;'],
  ])('paints it in the colours of %s', (name, gold) => {
    expect(motif(name)).toContain(gold);
  });

  it('takes every colour of its course’s rule, the first one included', () => {
    const page = motif('id-en');
    for (const colour of [
      '--bg: #0e1a33;',
      '--surface: #1a2848;',
      '--gold: #d4af37;',
    ])
      expect(page).toContain(colour);
  });
});

describe('the course list', () => {
  it('links every course', () => {
    const reply = respond('/', { names: ['en-id', 'id-en'], read: () => '' });
    expect(reply.status).toBe(200);
    expect(reply.body).toContain('href="/course/en-id"');
    expect(reply.body).toContain('href="/course/id-en"');
  });
});

describe('each kind, as a player reads it', () => {
  it.each([
    [
      'lexicon',
      ['rumah', 'house', 'home', 'Rumah saya besar.', 'My house is big.', 'A1'],
    ],
    ['destinations', ['Yogyakarta', 'The road reaches Yogyakarta.', 'rumah']],
    ['encounters', ['Market', 'home', 'Tier 1']],
    ['grammarNodes', ['ber-', 'rumah']],
    ['cultureCards', ['Batik', 'Batik is cloth patterned with wax and dye.']],
    ['motifs', ['Kawung', 'Javanese batik', 'bg', 'gold']],
    ['story', ['arrival']],
    ['currencies', ['Oleh-oleh']],
    ['prizes', ['Kartu pos wayang', 'collectible, rare', 'jawa']],
  ])('%s', (kind, texts) => {
    const reply = open(`/course/en-id?kind=${kind}`);
    expect(reply.status).toBe(200);
    for (const text of texts) expect(seen(reply)).toContain(text);
  });

  it('shows a word its pronunciation, caution and other forms', () => {
    const pack = fixture();
    Object.assign(word(pack), {
      pronunciation: '/ˈru.mah/',
      caution: 'Has a rude second sense.',
      variants: [{ target: 'omah', register: 'regional', region: 'Jawa' }],
    });
    const text = seen(open('/course/en-id?kind=lexicon', JSON.stringify(pack)));
    expect(text).toContain('/ˈru.mah/');
    expect(text).toContain('Has a rude second sense.');
    expect(text).toContain('omah (regional, Jawa)');
  });

  it("shows a card's phrases with their translations", () => {
    const pack = fixture();
    Object.assign(pack.cultureCards?.[0] ?? {}, { phrasePack: ['rumah'] });
    const text = seen(
      open('/course/en-id?kind=cultureCards', JSON.stringify(pack)),
    );
    expect(text).toContain('rumah: house, home');
  });

  it('marks each language, so a screen reader says it in its own voice', () => {
    const { body } = open('/course/en-id?kind=lexicon');
    expect(body).toContain('<h2 lang="id">rumah</h2>');
    expect(body).toContain('<p lang="en">house, home</p>');
  });

  it('writes content as text, never as markup', () => {
    const pack = fixture();
    word(pack).target = '<img src=x onerror="a">&';
    const { body } = open('/course/en-id?kind=lexicon', JSON.stringify(pack));
    expect(body).not.toContain('<img');
    expect(body).toContain('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;');
  });
});

describe('moving through items', () => {
  it('opens the first of every item, and says how many there are', () => {
    const text = seen(open('/course/en-id'));
    expect(text).toContain('1 of 10');
    expect(text).toContain('Yogyakarta');
  });

  it('links the items either side, keeping the filter', () => {
    const first = open('/course/en-id?kind=lexicon').body;
    expect(first).toContain('href="/course/en-id?kind=lexicon&amp;at=2"');
    expect(first).not.toContain('rel="prev"');
    const last = open('/course/en-id?kind=lexicon&at=2').body;
    expect(last).toContain('href="/course/en-id?kind=lexicon&amp;at=1"');
    expect(last).not.toContain('rel="next"');
  });

  it.each([
    ['0', '1 of 2'],
    ['-4', '1 of 2'],
    ['1.5', '1 of 2'],
    ['word', '1 of 2'],
    ['3', '2 of 2'],
    ['1e99', '2 of 2'],
  ])('a position of %s opens the nearest item', (at, position) => {
    expect(seen(open(`/course/en-id?kind=lexicon&at=${at}`))).toContain(
      position,
    );
  });
});

describe('filters', () => {
  it.each([
    ['kind=lexicon', '1 of 2'],
    ['status=draft', '1 of 1'],
    ['tag=market', '1 of 1'],
    ['tag=home', '1 of 3'],
    ['kind=lexicon&tag=home', '1 of 1'],
    ['kind=&status=&tag=', '1 of 10'],
  ])('%s', (query, position) => {
    const pack = twoWords();
    for (const items of Object.values(pack))
      if (Array.isArray(items))
        for (const item of items)
          if (item.review !== undefined && item.id !== 'pasar')
            item.review = {
              ...(item.review as Json),
              status: 'rejected',
            };
    expect(
      seen(open(`/course/en-id?${query}`, JSON.stringify(pack))),
    ).toContain(position);
  });

  it('says so when nothing matches', () => {
    const reply = open('/course/en-id?tag=none-such');
    expect(reply.status).toBe(200);
    expect(seen(reply)).toContain('No item matches');
  });

  it('offers the choices the course holds, the chosen one kept', () => {
    const { body } = open('/course/en-id?kind=lexicon&tag=market');
    expect(body).toContain('<option value="lexicon" selected>');
    expect(body).toContain('<option value="market" selected>');
    expect(body).toContain('<option value="home">');
  });
});

describe('a file that does not load', () => {
  it('names the malformed item and its field', () => {
    const pack = twoWords();
    word(pack).cefr = 'Z9';
    const reply = open('/course/en-id', JSON.stringify(pack));
    expect(reply.status).toBe(422);
    expect(seen(reply)).toContain('lexicon rumah');
    expect(seen(reply)).toContain('cefr');
  });

  it('says when the file is not JSON', () => {
    const reply = open('/course/en-id', '{"id":');
    expect(reply.status).toBe(422);
    expect(seen(reply)).toContain('not valid JSON');
  });
});

describe('addresses outside the courses', () => {
  it.each([
    '/course/none',
    '/course/',
    '/course/../../package',
    '/course/..%2f..%2fpackage',
    '/course/%2e%2e%2f%2e%2e%2fpackage',
    '/course//etc/passwd',
    '/course/%2Fetc%2Fpasswd',
    '/course/%',
    '/package.json',
    '//',
  ])('%s is refused and nothing is read', (url) => {
    const read: string[] = [];
    const reply = respond(url, {
      names: ['en-id'],
      read: (name) => {
        read.push(name);
        return '{}';
      },
    });
    expect(reply.status).toBe(404);
    expect(read).toEqual([]);
  });
});

describe('deciding (#108)', () => {
  const WORD = '/course/en-id?kind=lexicon&at=2';
  const second = (): Json => twoWords().lexicon?.[1] ?? {};

  it.each([
    ['approve', 'Approve', 'a'],
    ['edit', 'Edit', 'e'],
    ['reject', 'Reject', 'r'],
  ])('shows a control for %s, with its key', (_, name, key) => {
    const { body } = open(WORD);
    expect(body).toMatch(
      new RegExp(`aria-keyshortcuts="${key}"[^>]*>${name} <kbd>`),
    );
  });

  it('sends each decision for the item shown, as it was shown', () => {
    const { body } = open(WORD);
    const forms = body.match(/<form method="post"[\s\S]*?<\/form>/g) ?? [];
    expect(forms).toHaveLength(3);
    for (const form of forms) {
      expect(form).toContain('action="/course/en-id?kind=lexicon&amp;at=2"');
      expect(form).toContain('name="kind" value="lexicon"');
      expect(form).toContain('name="id" value="pasar"');
      expect(form).toContain(`name="version" value="${versionOf(second())}"`);
    }
  });

  it('offers the item to edit without its review block', () => {
    const text = /<textarea[^>]*>\n([\s\S]*?)<\/textarea>/.exec(
      open(WORD).body,
    )?.[1];
    const item = JSON.parse((text ?? '').replaceAll('&quot;', '"')) as Json;
    expect(item.id).toBe('pasar');
    expect(Object.keys(item)).not.toContain('review');
  });

  it('shows what was decided before, newest last', () => {
    const pack = twoWords();
    const [, word = {}] = pack.lexicon ?? [];
    word.review = {
      ...(word.review as Json),
      history: [
        { at: '2026-12-19T08:31:25Z', by: 'claude', change: 'Written.' },
        { at: '2026-12-20T03:00:00Z', by: 'operator', change: 'Approved.' },
      ],
    };
    expect(seen(open(WORD, JSON.stringify(pack)))).toMatch(
      /2026-12-19 claude: Written\..*2026-12-20 operator: Approved\./,
    );
  });

  it('shows why a decision was refused, and keeps what was typed', () => {
    const { status, body } = respond(
      WORD,
      { names: ['en-id'], read: () => JSON.stringify(twoWords()) },
      { status: 422, message: 'An item keeps its <id>.', item: '{"id":"x"' },
    );
    expect(status).toBe(422);
    expect(body).toContain('<p role="alert">An item keeps its &lt;id&gt;.</p>');
    expect(body).toContain('<details id="edit" open>');
    expect(body).toContain('{&quot;id&quot;:&quot;x&quot;</textarea>');
  });

  it('runs one script, its own', () => {
    expect(open(WORD).body.match(/<script[^>]*>/g)).toEqual([
      '<script src="/keys.js">',
    ]);
  });
});

describe('where a decision returns to (#108)', () => {
  it('keeps the filter and the position the page knows', () => {
    expect(
      decisionReturn(
        'en-id',
        new URLSearchParams('kind=word&status=draft&tag=food&at=3'),
      ),
    ).toBe('/course/en-id?kind=word&status=draft&tag=food&at=3');
  });

  it('drops every other part of the address, so it can never send the browser elsewhere', () => {
    expect(
      decisionReturn(
        'en-id',
        new URLSearchParams('at=2&next=https://elsewhere.example&location=//x'),
      ),
    ).toBe('/course/en-id?at=2');
  });

  it('is the course alone when the page had no filter or position', () => {
    expect(decisionReturn('en-id', new URLSearchParams(''))).toBe(
      '/course/en-id',
    );
  });

  it('drops an empty filter', () => {
    expect(decisionReturn('en-id', new URLSearchParams('kind=&at=1'))).toBe(
      '/course/en-id?at=1',
    );
  });

  it('encodes the course name', () => {
    expect(decisionReturn('a b', new URLSearchParams('at=1'))).toBe(
      '/course/a%20b?at=1',
    );
  });
});
