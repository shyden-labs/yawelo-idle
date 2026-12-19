import { describe, expect, it } from 'vitest';
import {
  bandSizes,
  buildPool,
  candidate,
  checkFloor,
  checkLicences,
  checkSha,
  frequencyRanks,
  lemmaOfLine,
  listedLevels,
  merge,
  poolJson,
  rankedLevels,
  type Candidate,
  type Entry,
  type Source,
} from '../../tools/word-pools/pools.ts';

/** The word-pool intake (#105), over small stand-ins for each file it reads. */

const source = (over: Partial<Source> = {}): Source => ({
  id: 'wiktionary-id',
  file: 'id.jsonl.gz',
  url: 'https://kaikki.org/id.jsonl.gz',
  retrieved: '2026-12-19',
  sha256: 'aa',
  licence: 'CC-BY-SA-4.0',
  ...over,
});

const noun = (lemma: string, over: Partial<Candidate> = {}): Candidate => ({
  lemma,
  pos: 'noun',
  glosses: [`${lemma} gloss`],
  translations: [],
  sensitive: false,
  ...over,
});

const entry = (over: Partial<Entry> = {}): Entry => ({
  word: 'rumah',
  pos: 'noun',
  senses: [{ glosses: ['house'] }],
  ...over,
});

const CSV = [
  'headword,pos,CEFR,CoreInventory 1,CoreInventory 2,Threshold',
  'house,noun,A1,,,',
  'house,verb,B2,,,',
  'a.m./am,adverb,A1,,,',
  'nice,adjective,A2,,,',
  'can,modal auxiliary,A1,,,',
  'abandon,verb,B1,"News, lifestyles",,',
  '',
].join('\n');

describe('a source', () => {
  it('passes with a licence the game ships', () => {
    expect(() => {
      checkLicences([source()]);
    }).not.toThrow();
  });

  it('passes with a licence on the reviewed list', () => {
    expect(() => {
      checkLicences([source({ licence: 'LicenseRef-CEFR-J' })]);
    }).not.toThrow();
  });

  it.each(['', 'GPL-3.0-only', 'unknown'])(
    'is refused by name with the licence "%s"',
    (licence) => {
      expect(() => {
        checkLicences([source(), source({ id: 'odd', licence })]);
      }).toThrow(`odd: licence "${licence}"`);
    },
  );

  it('passes when the file is the one recorded', () => {
    expect(() => {
      checkSha(source(), 'aa');
    }).not.toThrow();
  });

  it('is refused when the file is not the one recorded', () => {
    expect(() => {
      checkSha(source(), 'bb');
    }).toThrow('wiktionary-id: id.jsonl.gz is bb, not the recorded aa');
  });
});

describe('the frequency list', () => {
  it('ranks words in the order it lists them, from 1', () => {
    expect([...frequencyRanks('aku 20\nkau 10\n')]).toEqual([
      ['aku', 1],
      ['kau', 2],
    ]);
  });

  it('keeps a repeated word at its first rank', () => {
    expect(frequencyRanks('aku 20\nkau 10\naku 5\n').get('aku')).toBe(1);
  });
});

describe('a line of the extract', () => {
  it('gives its word without being parsed', () => {
    expect(
      lemmaOfLine(
        '{"pos": "noun", "word": "rumah", "lang": "Indonesian"}',
        'Indonesian',
      ),
    ).toBe('rumah');
  });

  it('reads an escaped word', () => {
    expect(
      lemmaOfLine(
        '{"word": "caf\\u00e9 \\"x\\"", "lang": "English"}',
        'English',
      ),
    ).toBe('café "x"');
  });

  it('is refused when it names no word, so a changed layout is seen', () => {
    expect(() => lemmaOfLine('{"w": 1}', 'English')).toThrow(
      'no English word in: {"w": 1}',
    );
  });
});

describe('an entry', () => {
  it('becomes a candidate with its innermost glosses', () => {
    expect(
      candidate(
        entry({
          senses: [{ glosses: ['house:', 'abode'] }, { glosses: ['home'] }],
        }),
      ),
    ).toEqual({
      lemma: 'rumah',
      pos: 'noun',
      glosses: ['abode', 'home'],
      translations: [],
      sensitive: false,
    });
  });

  it('carries its Indonesian translations, its own before its senses’', () => {
    expect(
      candidate(
        entry({
          word: 'free',
          pos: 'adj',
          senses: [
            {
              glosses: ['not imprisoned'],
              translations: [
                { lang_code: 'id', word: 'bebas' },
                { lang_code: 'ms', word: 'merdeka' },
              ],
            },
          ],
          translations: [
            { lang_code: 'id', word: 'gratis' },
            { lang_code: 'id', word: 'bebas' },
            { lang_code: 'id', word: 'logat', tags: ['obsolete'] },
            { lang_code: 'id' },
          ],
        }),
      )?.translations,
    ).toEqual(['gratis', 'bebas']);
  });

  it.each([
    'form-of',
    'alt-of',
    'obsolete',
    'archaic',
    'rare',
    'dialectal',
    'slang',
    'misspelling',
    'abbreviation',
  ])('loses a sense tagged %s', (tag) => {
    expect(
      candidate(
        entry({
          senses: [{ glosses: ['old'], tags: [tag] }, { glosses: ['house'] }],
        }),
      )?.glosses,
    ).toEqual(['house']);
  });

  it.each(['vulgar', 'offensive', 'derogatory', 'slur'])(
    'loses a sense tagged %s and is marked sensitive',
    (tag) => {
      expect(
        candidate(
          entry({
            senses: [{ glosses: ['rude'], tags: [tag] }, { glosses: ['dog'] }],
          }),
        ),
      ).toMatchObject({ glosses: ['dog'], sensitive: true });
    },
  );

  it.each([
    [
      'no sense left',
      entry({ senses: [{ glosses: ['x'], tags: ['archaic'] }] }),
    ],
    ['no senses', { word: 'rumah', pos: 'noun' }],
    ['a sense without a gloss', entry({ senses: [{}] })],
    ['a part of speech no lesson teaches', entry({ pos: 'suffix' })],
    ['a capital letter', entry({ word: 'Jakarta' })],
    ['more than one word', entry({ word: 'rumah sakit' })],
    ['a single letter that is no word', entry({ word: 'b' })],
  ])('is no candidate with %s', (_why, each) => {
    expect(candidate(each)).toBeUndefined();
  });

  it.each(['a', 'i'])('is a candidate as the one-letter word %s', (word) => {
    expect(candidate(entry({ word }))?.lemma).toBe(word);
  });

  it.each(['anak-anak', "o'clock"])('is a candidate as %s', (word) => {
    expect(candidate(entry({ word }))?.lemma).toBe(word);
  });
});

describe('candidates of one word', () => {
  it('join when they share a part of speech, without repeats, sensitive if either is', () => {
    expect(
      merge([
        noun('bank', { glosses: ['money', 'x'], translations: ['bank'] }),
        noun('bank', {
          glosses: ['x', 'river'],
          translations: ['tepi'],
          sensitive: true,
        }),
      ]),
    ).toEqual([
      noun('bank', {
        glosses: ['money', 'x', 'river'],
        translations: ['bank', 'tepi'],
        sensitive: true,
      }),
    ]);
  });

  it('stay apart as different parts of speech', () => {
    expect(merge([noun('run'), noun('run', { pos: 'verb' })])).toHaveLength(2);
  });

  it('keep every translation, however many', () => {
    const translations = ['1', '2', '3', '4', '5', '6'];
    expect(merge([noun('house', { translations })])[0]?.translations).toEqual(
      translations,
    );
  });

  it('keep at most five glosses', () => {
    expect(
      merge([noun('set', { glosses: ['1', '2', '3', '4', '5', '6'] })])[0]
        ?.glosses,
    ).toEqual(['1', '2', '3', '4', '5']);
  });
});

describe('the English levels', () => {
  const levels = (lemma: string, pos: string) => listedLevels(CSV)(lemma, pos);

  it.each([
    ['house', 'noun', 'A1'],
    ['am', 'adv', 'A1'],
    ['nice', 'adj', 'A2'],
    ['can', 'verb', 'A1'],
    ['abandon', 'verb', 'B1'],
  ])('put %s (%s) at %s', (lemma, pos, level) => {
    expect(levels(lemma, pos)).toBe(level);
  });

  it.each([
    ['house', 'verb'],
    ['zebra', 'noun'],
  ])('leave %s (%s) out', (lemma, pos) => {
    expect(levels(lemma, pos)).toBeUndefined();
  });

  it('keep the lowest level of a word listed twice', () => {
    expect(listedLevels(`${CSV}nice,adjective,A1,,,\n`)('nice', 'adj')).toBe(
      'A1',
    );
  });

  it('refuse a part of speech they cannot map', () => {
    expect(() => listedLevels('h\nx,gerund,A1,,,\n')).toThrow('gerund');
  });

  it('size each band by its distinct headwords', () => {
    expect(bandSizes(`${CSV}house,adjective,A1,,,\n`)).toEqual({
      A1: 3,
      A2: 1,
      B1: 1,
    });
  });
});

describe('the Indonesian levels', () => {
  const levels = (lemma: string, pos: string) =>
    rankedLevels(['satu', 'dua', 'tiga', 'empat', 'lima'], {
      A1: 2,
      A2: 1,
      B1: 1,
    })(lemma, pos);

  it.each([
    ['satu', 'A1'],
    ['dua', 'A1'],
    ['tiga', 'A2'],
    ['empat', 'B1'],
    ['lima', undefined],
    ['enam', undefined],
  ])('put %s at %s by its place in frequency order', (lemma, level) => {
    expect(levels(lemma, 'noun')).toBe(level);
  });
});

describe('a pool', () => {
  const pool = () =>
    buildPool({
      read: new Set(['dua', 'satu', 'kasar', 'sukar', 'langka', 'kuno']),
      candidates: [
        noun('dua'),
        noun('satu', { translations: ['one'], sensitive: true }),
        noun('kasar'),
        noun('sukar'),
      ],
      ranks: new Map([
        ['satu', 1],
        ['dua', 2],
        ['kasar', 3],
        ['sukar', 4],
        ['kuno', 5],
      ]),
      levels: (lemma) => (lemma === 'sukar' ? undefined : 'A1'),
      exclusions: [{ lemma: 'kasar', why: 'a test' }],
      licence: 'CC-BY-SA-4.0',
    });

  it('lists its words by rank, each with its source and licence', () => {
    expect(pool().items).toEqual([
      {
        lemma: 'satu',
        pos: 'noun',
        rank: 1,
        cefr: 'A1',
        glosses: ['satu gloss'],
        translations: ['one'],
        sensitive: true,
        source: 'wiktionary:satu',
        licence: 'CC-BY-SA-4.0',
      },
      {
        lemma: 'dua',
        pos: 'noun',
        rank: 2,
        cefr: 'A1',
        glosses: ['dua gloss'],
        source: 'wiktionary:dua',
        licence: 'CC-BY-SA-4.0',
      },
    ]);
  });

  it('accounts for every lemma it read, once', () => {
    expect(pool().counts).toEqual({
      read: 6,
      infrequent: 1,
      unusable: 1,
      aboveB1: 1,
      excluded: 1,
      kept: 2,
    });
  });

  it('refuses an exclusion that matches no word, so a typo is seen', () => {
    expect(() =>
      buildPool({
        read: new Set(['satu']),
        candidates: [noun('satu')],
        ranks: new Map([['satu', 1]]),
        levels: () => 'A1',
        exclusions: [{ lemma: 'saru', why: 'a typo' }],
        licence: 'CC-BY-SA-4.0',
      }),
    ).toThrow('saru');
  });

  it('is the same text whatever order its words were read in', () => {
    const { items } = pool();
    expect(poolJson(items)).toBe(
      `[\n${items.map((item) => JSON.stringify(item)).join(',\n')}\n]\n`,
    );
  });
});

describe('the floor', () => {
  const counts = {
    read: 10,
    infrequent: 3,
    unusable: 2,
    aboveB1: 1,
    excluded: 0,
    kept: 4,
  };

  it('passes a run that read and kept as much as the measured run', () => {
    expect(() => {
      checkFloor('id', counts, { read: 10, kept: 4 });
    }).not.toThrow();
  });

  it.each([
    ['read', { read: 11, kept: 4 }, 'id: read 10 lemmas, fewer than 11'],
    ['kept', { read: 10, kept: 5 }, 'id: kept 4 lemmas, fewer than 5'],
  ])('refuses a run that %s too few', (_what, floor, message) => {
    expect(() => {
      checkFloor('id', counts, floor);
    }).toThrow(message);
  });
});
