import { describe, expect, it } from 'vitest';
import enId from './fixtures/en-id.min.json' with { type: 'json' };
import idEn from './fixtures/id-en.min.json' with { type: 'json' };
import {
  COARSE_WORDS,
  EVERYDAY_PAIRS,
  loadCourse,
  structureChecks,
  type LoadError,
  type StructureCheck,
} from '../src/index';

/**
 * Register labels (#380; spec D19): every sense says how formal it is, an
 * everyday word shows its informal form, and no rude sense goes unwarned.
 * Each fault is planted in the minimal pack's one word.
 */

type Json = Record<string, unknown>;
type Pack = typeof enId;

/** The minimal pack as JSON, its one word changed; undefined leaves a field out. */
const packWith = (change: Json, pack: Pack | typeof idEn = enId): unknown =>
  JSON.parse(
    JSON.stringify({
      ...pack,
      lexicon: pack.lexicon.map((item) => ({ ...item, ...change })),
    }),
  ) as unknown;

const errorsOf = (change: Json): readonly LoadError[] => {
  const result = loadCourse(packWith(change));
  return result.ok ? [] : result.errors;
};

const check = (name: string, json: unknown): StructureCheck => {
  const result = loadCourse(json);
  if (!result.ok)
    throw new Error(result.errors.map(({ message }) => message).join('\n'));
  const found = structureChecks(result.course).find(
    (each) => each.name === name,
  );
  if (found === undefined) throw new Error(`no check named ${name}`);
  return found;
};

const example = { target: 'Rumah.', translation: 'House.' };

describe('a word’s register (AC2)', () => {
  it.each(['formal', 'neutral', 'informal', 'slang'])(
    'may be %s',
    (register) => {
      expect(errorsOf({ register })).toEqual([]);
    },
  );

  it('may be regional when it names the region', () => {
    expect(errorsOf({ register: 'regional', region: 'Jakarta' })).toEqual([]);
  });

  it('may come with variants and a caution', () => {
    expect(
      errorsOf({
        variants: [
          { target: 'omah', register: 'regional', region: 'Jawa Tengah' },
          { target: 'rumahnya', register: 'informal' },
        ],
        caution: 'Careful: also used as an insult.',
      }),
    ).toEqual([]);
  });

  it.each([
    ['no register', { register: undefined }, 'register'],
    ['an unknown register', { register: 'offensive' }, 'register'],
    ['a regional register with no region', { register: 'regional' }, 'region'],
    [
      'a regional register with a blank region',
      { register: 'regional', region: ' ' },
      'region',
    ],
    ['a region without a regional register', { region: 'Jakarta' }, 'region'],
    ['a blank caution', { caution: ' ' }, 'caution'],
    [
      'a variant without a register',
      { variants: [{ target: 'omah' }] },
      'variants.0.register',
    ],
    [
      'a regional variant with no region',
      { variants: [{ target: 'omah', register: 'regional' }] },
      'variants.0.region',
    ],
    [
      'a variant with no text',
      { variants: [{ target: ' ', register: 'informal' }] },
      'variants.0.target',
    ],
    ['an example without a register', { example }, 'example.register'],
  ])('is refused with %s, naming the word', (_what, change, field) => {
    expect(errorsOf(change)).toMatchObject([
      { kind: 'lexicon', item: 'rumah', field },
    ]);
  });
});

describe('a coarse word carries a caution (AC3)', () => {
  const NAME = 'cautions on coarse words';

  it('passes the minimal pack, judging its one form', () => {
    expect(check(NAME, packWith({}))).toMatchObject({ judged: 1, errors: [] });
  });

  it.each([
    ['as the word', { target: 'Anjing' }, 'anjing'],
    ['inside a phrase', { target: 'rumah anjing' }, 'anjing'],
    [
      'as a variant',
      { variants: [{ target: 'bangsat', register: 'informal' }] },
      'bangsat',
    ],
  ])('refuses one without it %s', (_where, change, word) => {
    expect(check(NAME, packWith(change)).errors).toEqual([
      {
        kind: 'lexicon',
        item: 'rumah',
        field: 'caution',
        message: `lexicon rumah: "${word}" is on the coarse-word list, so it needs a caution`,
      },
    ]);
  });

  it('passes one that carries it', () => {
    const change = { target: 'anjing', caution: 'Also used as an insult.' };
    expect(check(NAME, packWith(change)).errors).toEqual([]);
  });

  it('reads the English list for a course that teaches English', () => {
    expect(
      check(NAME, packWith({ target: 'bastard' }, idEn)).errors,
    ).toHaveLength(1);
  });

  it('leaves an ordinary word on the list alone', () => {
    expect(check(NAME, packWith({ target: 'ayam' })).errors).toEqual([]);
  });

  it.each(['id', 'en'] as const)(
    'records the source and licence of the %s list, and sets aside only words on it',
    (language) => {
      const { source, licence, words, ordinary } = COARSE_WORDS[language];
      expect(source).toMatch(/^https:/);
      expect(licence).toMatch(/^CC-BY/);
      expect(ordinary.filter((word) => !words.includes(word))).toEqual([]);
    },
  );
});

describe('an everyday word in region 1 shows its informal form (AC4)', () => {
  const NAME = 'everyday informal forms';
  const nggak = { target: 'nggak', register: 'informal' };

  it('passes the minimal pack, judging its one word', () => {
    expect(check(NAME, packWith({}))).toMatchObject({ judged: 1, errors: [] });
  });

  it('passes a word that shows it', () => {
    const change = { target: 'tidak', variants: [nggak] };
    expect(check(NAME, packWith(change)).errors).toEqual([]);
  });

  it.each([
    ['en-id', enId, 'Tidak', 'nggak', 'rumah'],
    ['id-en', idEn, 'going to', 'gonna', 'house'],
  ] as const)(
    'refuses a word of %s that does not',
    (_course, pack, target, informal, item) => {
      expect(check(NAME, packWith({ target }, pack)).errors).toEqual([
        {
          kind: 'lexicon',
          item,
          field: 'variants',
          message: `lexicon ${item}: "${target}" needs its informal form "${informal}" as a variant`,
        },
      ]);
    },
  );

  it('refuses the informal form under another register', () => {
    const change = {
      target: 'tidak',
      variants: [{ ...nggak, register: 'formal' }],
    };
    expect(check(NAME, packWith(change)).errors).toHaveLength(1);
  });

  it('leaves a later region alone', () => {
    const json = packWith({ target: 'tidak' }) as Pack;
    const regions = [
      { id: 'first', country: 'id', motifs: [] },
      ...json.regions,
    ];
    expect(check(NAME, { ...json, regions })).toMatchObject({
      judged: 0,
      errors: [],
    });
  });

  it.each(
    Object.values(EVERYDAY_PAIRS)
      .flat()
      .map(({ standard, informal, sources }) => ({
        pair: `${standard} / ${informal}`,
        hosts: sources.map((url) => url.split('/')[2]),
      })),
  )('rests $pair on two different sources', ({ hosts }) => {
    expect(new Set(hosts).size).toBeGreaterThanOrEqual(2);
  });
});

describe('no word in region 1 is slang only (AC5)', () => {
  const NAME = 'slang in region 1';
  const slang = (register: string) => ({
    register: 'slang',
    variants: [{ target: 'omah', register, region: undefined }],
  });

  it('refuses a slang word with no other form', () => {
    expect(check(NAME, packWith({ register: 'slang' })).errors).toEqual([
      {
        kind: 'lexicon',
        item: 'rumah',
        field: 'register',
        message:
          'lexicon rumah: is slang only, which starts in region 2; give it a formal, neutral or informal form',
      },
    ]);
  });

  it('refuses one whose other form is slang too', () => {
    expect(check(NAME, packWith(slang('slang'))).errors).toHaveLength(1);
  });

  it.each(['formal', 'neutral', 'informal'])(
    'passes one with a %s form',
    (register) => {
      expect(check(NAME, packWith(slang(register)))).toMatchObject({
        judged: 1,
        errors: [],
      });
    },
  );
});
