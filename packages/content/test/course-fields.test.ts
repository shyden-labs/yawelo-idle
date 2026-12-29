import { describe, expect, it } from 'vitest';
import enId from './fixtures/en-id.min.json' with { type: 'json' };
import { loadCourse } from '../src/index';

/**
 * The fields core's CourseData reads, as the pack carries them (#462 AC1).
 * Each case replaces fields on the one item of a kind in the minimal pack.
 */
type Json = Record<string, unknown>;

const withItem = (kind: string, change: Json): unknown => {
  const pack = JSON.parse(JSON.stringify(enId)) as Record<string, Json[]>;
  const items = (pack[kind] ?? []).map((item) => ({ ...item, ...change }));
  // Through JSON, so a field changed to undefined is a field left out.
  return JSON.parse(JSON.stringify({ ...pack, [kind]: items })) as unknown;
};

/**
 * `[kind, item, field, why]` of each refusal, or `[]` when the pack loads. A
 * schema lacking a field refuses it too, as an unknown key, so `why` tells the
 * two apart.
 */
const refused = (json: unknown) => {
  const result = loadCourse(json);
  return result.ok
    ? []
    : result.errors.map(({ kind, item, field, message }) => [
        kind,
        item,
        field,
        message.includes('Unrecognized key') ? 'unknown key' : 'bad value',
      ]);
};

const DAY = 86_400_000;

describe('a destination’s arrival beat is one line (#111 AC4)', () => {
  it.each(['Two\nlines.', ' ', ''])('refuses %j', (beat) => {
    expect(refused(withItem('destinations', { beat }))).toEqual([
      ['destinations', 'yogyakarta', 'beat', 'bad value'],
    ]);
  });
});

describe('each field core reads is required (#462 AC1)', () => {
  it.each([
    ['destinations', 'yogyakarta', 'name'],
    ['destinations', 'yogyakarta', 'beat'],
    ['destinations', 'yogyakarta', 'region'],
    ['destinations', 'yogyakarta', 'lexicon'],
    ['encounters', 'market', 'name'],
    ['encounters', 'market', 'region'],
    ['encounters', 'market', 'tags'],
    ['encounters', 'market', 'tier'],
    ['cardSets', 'crafts', 'region'],
    ['cardSets', 'crafts', 'bonus'],
    ['cultureCards', 'batik', 'name'],
    ['cultureCards', 'batik', 'kind'],
    ['cultureCards', 'batik', 'fact'],
    ['cultureCards', 'batik', 'sensitivity'],
    ['cultureCards', 'batik', 'region'],
    ['cultureCards', 'batik', 'setId'],
    ['cultureCards', 'batik', 'tags'],
    ['cultureCards', 'batik', 'bonus'],
    ['cultureCards', 'batik', 'phrasePack'],
    ['cultureCards', 'batik', 'scope'],
    ['regions', 'jawa', 'country'],
    ['grammarNodes', 'ber-', 'region'],
    ['grammarNodes', 'ber-', 'roots'],
    ['grammarNodes', 'ber-', 'derived'],
  ])('%s %s: %s', (kind, item, field) => {
    expect(refused(withItem(kind, { [field]: undefined }))).toEqual([
      [kind, item, field, 'bad value'],
    ]);
  });
});

describe('values core cannot play are refused (#462 AC1)', () => {
  it.each([
    ['tier 0', 'encounters', 'market', 'tier', 0],
    ['tier 7', 'encounters', 'market', 'tier', 7],
    ['a tier between rungs', 'encounters', 'market', 'tier', 1.5],
    ['an Encounter with no tags', 'encounters', 'market', 'tags', []],
    ['a card with no tags', 'cultureCards', 'batik', 'tags', []],
    ['a card of no known kind', 'cultureCards', 'batik', 'kind', 'craft'],
    ['a card fact of two lines', 'cultureCards', 'batik', 'fact', 'One.\nTwo.'],
    ['a blank card fact', 'cultureCards', 'batik', 'fact', ' \t '],
    ['a set bonus of 0', 'cardSets', 'crafts', 'bonus', 0],
    ['a card bonus below 0', 'cultureCards', 'batik', 'bonus', -0.05],
    ['a grammar node with no roots', 'grammarNodes', 'ber-', 'roots', []],
  ])('%s', (_name, kind, item, field, value) => {
    expect(refused(withItem(kind, { [field]: value }))).toEqual([
      [kind, item, field, 'bad value'],
    ]);
  });

  it('a festival window that ends when it starts', () => {
    const windows = [{ startWallMs: DAY, endWallMs: DAY }];
    expect(
      refused(withItem('cultureCards', { festival: { windows } })),
    ).toEqual([
      ['cultureCards', 'batik', 'festival.windows.0.endWallMs', 'bad value'],
    ]);
  });

  it('an unknown key on an Encounter', () => {
    expect(refused(withItem('encounters', { price: 1 }))).toEqual([
      ['encounters', 'market', 'price', 'unknown key'],
    ]);
  });
});

describe('a card’s scope (#1375 AC1)', () => {
  it.each([
    [
      'a scope of no known kind',
      'cultureCards',
      'batik',
      'scope',
      { kind: 'island' },
      'scope.kind',
    ],
    [
      'a town card naming no town',
      'cultureCards',
      'batik',
      'scope',
      { kind: 'town' },
      'scope.town',
    ],
    [
      'a country name in place of its code',
      'regions',
      'jawa',
      'country',
      'Indonesia',
      'country',
    ],
    ['an alpha-3 country code', 'regions', 'jawa', 'country', 'idn', 'country'],
    [
      'an upper-case country code',
      'regions',
      'jawa',
      'country',
      'ID',
      'country',
    ],
  ])('refuses %s', (_name, kind, item, field, value, at) => {
    expect(refused(withItem(kind, { [field]: value }))).toEqual([
      [kind, item, at, 'bad value'],
    ]);
  });

  it('refuses a town on a country card', () => {
    const scope = { kind: 'country', town: 'yogyakarta' };
    expect(refused(withItem('cultureCards', { scope }))).toEqual([
      ['cultureCards', 'batik', 'scope.town', 'unknown key'],
    ]);
  });

  it.each([
    { kind: 'country' },
    { kind: 'region' },
    { kind: 'town', town: 'yogyakarta' },
  ])('loads a card of scope $kind', (scope) => {
    expect(refused(withItem('cultureCards', { scope }))).toEqual([]);
  });
});

describe('optional fields (#462 AC1)', () => {
  it('loads a tier at each end of the ladder', () => {
    expect(
      [1, 6].map((tier) => refused(withItem('encounters', { tier }))),
    ).toEqual([[], []]);
  });

  it('loads a card with a festival', () => {
    const windows = [{ startWallMs: 0, endWallMs: DAY }];
    expect(
      refused(withItem('cultureCards', { festival: { windows } })),
    ).toEqual([]);
  });
});

describe('a story line (#115)', () => {
  it.each(['Two\nlines.', ' ', ''])('refuses the text %j (AC2)', (text) => {
    expect(refused(withItem('story', { text }))).toEqual([
      ['story', 'arrival', 'text', 'bad value'],
    ]);
  });

  it.each(['step', 'text'])('requires its %s', (field) => {
    expect(refused(withItem('story', { [field]: undefined }))).toEqual([
      ['story', 'arrival', field, 'bad value'],
    ]);
  });

  it('refuses a step the first 30 minutes do not have (AC1)', () => {
    expect(refused(withItem('story', { step: 'first-boss' }))).toEqual([
      ['story', 'arrival', 'step', 'bad value'],
    ]);
  });

  /** A claude-checked block with every piece of evidence but a label audit. */
  const unaudited = {
    status: 'claude-checked',
    reviewer: 'claude',
    reviewedAt: '2026-12-26T17:00:00Z',
    notes: null,
    sources: [
      'https://en.wiktionary.org/wiki/x',
      'https://id.wiktionary.org/wiki/x',
    ],
    backTranslation: 'Selamat datang di Jakarta.',
    labelAudit: null,
    history: [{ at: '2026-12-26T17:00:00Z', by: 'claude', change: 'checked' }],
  };

  it('needs a label audit when it is three words or fewer (AC5)', () => {
    const short = { text: 'Welcome to Jakarta.', review: unaudited };
    expect(refused(withItem('story', short))).toEqual([
      ['story', 'arrival', 'review.labelAudit', 'bad value'],
    ]);
  });

  it('needs none when it is four words or more (AC5)', () => {
    const long = { text: 'Welcome to busy Jakarta.', review: unaudited };
    expect(refused(withItem('story', long))).toEqual([]);
  });
});

describe("a layer currency's name (#1368 AC5)", () => {
  it.each(['Two\nlines.', ' ', ''])('refuses the name %j', (name) => {
    expect(refused(withItem('currencies', { name }))).toEqual([
      ['currencies', 'souvenirs', 'name', 'bad value'],
    ]);
  });

  it.each(['id', 'name'])('requires its %s', (field) => {
    expect(refused(withItem('currencies', { [field]: undefined }))).toEqual([
      ['currencies', field === 'id' ? '#0' : 'souvenirs', field, 'bad value'],
    ]);
  });

  it('refuses a currency the game does not have', () => {
    expect(refused(withItem('currencies', { id: 'gems' }))).toEqual([
      ['currencies', 'gems', 'id', 'bad value'],
    ]);
  });

  it('needs a label audit, as a name of three words or fewer', () => {
    const unaudited = {
      status: 'claude-checked',
      reviewer: 'claude',
      reviewedAt: '2026-12-27T10:00:00Z',
      notes: null,
      sources: [
        'https://en.wiktionary.org/wiki/oleh-oleh',
        'https://kbbi.kemendikdasmen.go.id/entri/oleh-oleh',
      ],
      backTranslation: 'Small gifts',
      labelAudit: null,
      history: [
        { at: '2026-12-27T10:00:00Z', by: 'claude', change: 'checked' },
      ],
    };
    expect(refused(withItem('currencies', { review: unaudited }))).toEqual([
      ['currencies', 'souvenirs', 'review.labelAudit', 'bad value'],
    ]);
  });
});

describe('a prize in the catalogue (#1515 AC1, AC3, AC5, AC6)', () => {
  it.each(['Two\nlines.', ' ', ''])('refuses the name %j', (name) => {
    expect(refused(withItem('prizes', { name }))).toEqual([
      ['prizes', 'wayang-postcard', 'name', 'bad value'],
    ]);
  });

  it.each(['id', 'kind', 'rarity', 'name'])('requires its %s', (field) => {
    expect(refused(withItem('prizes', { [field]: undefined }))).toEqual([
      ['prizes', field === 'id' ? '#0' : 'wayang-postcard', field, 'bad value'],
    ]);
  });

  it.each([
    ['kind', 'ticket'],
    ['rarity', 'legendary'],
  ])('refuses the %s %j, which the game does not have', (field, value) => {
    expect(refused(withItem('prizes', { [field]: value }))).toEqual([
      ['prizes', 'wayang-postcard', field, 'bad value'],
    ]);
  });

  it('refuses a collectible with no book chapter (AC6)', () => {
    expect(refused(withItem('prizes', { chapter: undefined }))).toEqual([
      ['prizes', 'wayang-postcard', 'chapter', 'bad value'],
    ]);
  });

  it('refuses a collectible whose chapter names no region (AC6)', () => {
    expect(refused(withItem('prizes', { chapter: 'bali' }))).toEqual([
      ['prizes', 'wayang-postcard', 'chapter', 'bad value'],
    ]);
  });

  it.each(['cosmetic', 'title', 'badge', 'boost'])(
    'refuses a book chapter on a %s, which no page holds (AC6)',
    (kind) => {
      expect(refused(withItem('prizes', { kind }))).toEqual([
        ['prizes', 'wayang-postcard', 'chapter', 'bad value'],
      ]);
    },
  );

  it.each(['cosmetic', 'title', 'badge', 'boost'])(
    'takes a %s with no chapter',
    (kind) => {
      expect(refused(withItem('prizes', { kind, chapter: undefined }))).toEqual(
        [],
      );
    },
  );

  it("refuses a supporter-pack cosmetic, never in the lottery's pool (AC3)", () => {
    expect(refused(withItem('prizes', { supporter: true }))).toEqual([
      ['prizes', 'wayang-postcard', 'supporter', 'unknown key'],
    ]);
  });

  it('needs a label audit, as a name of three words or fewer (AC5)', () => {
    const unaudited = {
      status: 'claude-checked',
      reviewer: 'claude',
      reviewedAt: '2026-12-30T00:00:00Z',
      notes: null,
      sources: [
        'https://id.wikipedia.org/wiki/Wayang',
        'https://kbbi.kemendikdasmen.go.id/entri/kartu%20pos',
      ],
      backTranslation: 'Wayang postcard',
      labelAudit: null,
      history: [
        { at: '2026-12-30T00:00:00Z', by: 'claude', change: 'checked' },
      ],
    };
    expect(refused(withItem('prizes', { review: unaudited }))).toEqual([
      ['prizes', 'wayang-postcard', 'review.labelAudit', 'bad value'],
    ]);
  });
});
