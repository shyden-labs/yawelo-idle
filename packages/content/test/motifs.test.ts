import { describe, expect, it } from 'vitest';
import enId from './fixtures/en-id.min.json' with { type: 'json' };
import {
  loadCourse,
  structureChecks,
  type CoursePack,
  type StructureCheck,
} from '../src/index';

/**
 * The motif record and its gates (#110; spec §7): what a motif must record,
 * the restricted designs that never ship, and every motif used by a region.
 */

type Json = Record<string, unknown>;

/** The minimal pack as JSON, its one motif changed. */
const withMotif = (change: Json, rest: Json = {}): unknown =>
  // Through JSON, so a field changed to undefined is a field left out.
  JSON.parse(
    JSON.stringify({
      ...enId,
      motifs: enId.motifs.map((motif) => ({ ...motif, ...change })),
      ...rest,
    }),
  ) as unknown;

const loaded = (json: unknown): CoursePack => {
  const result = loadCourse(json);
  if (!result.ok)
    throw new Error(result.errors.map(({ message }) => message).join('\n'));
  return result.course;
};

const refusedFields = (json: unknown): readonly string[] => {
  const result = loadCourse(json);
  return result.ok
    ? []
    : result.errors.map(({ kind, item, field }) => `${kind} ${item} ${field}`);
};

const check = (json: unknown, name: string): StructureCheck => {
  const found = structureChecks(loaded(json)).find(
    (each) => each.name === name,
  );
  if (found === undefined) throw new Error(`no check named ${name}`);
  return found;
};

const DESIGNS = 'restricted designs';
const REFERENCES = 'references';

describe('a motif records its tradition (#110 AC1)', () => {
  it.each([
    'name',
    'tradition',
    'region',
    'palette',
    'generator',
    'sourceNote',
    'source',
    'licence',
    'review',
  ])('refuses a motif with no %s', (field) => {
    expect(refusedFields(withMotif({ [field]: undefined }))).toEqual([
      `motifs kawung ${field}`,
    ]);
  });

  it('refuses a blank sourceNote', () => {
    expect(refusedFields(withMotif({ sourceNote: ' ' }))).toEqual([
      'motifs kawung sourceNote',
    ]);
  });

  it('refuses an empty palette', () => {
    expect(refusedFields(withMotif({ palette: [] }))).toEqual([
      'motifs kawung palette',
    ]);
  });

  it.each([
    ['two', ['bg', 'gold']],
    ['four', ['bg', 'gold', 'jawa-accent', 'ink']],
  ])(
    'refuses a palette of %s: ground, line and accent (#126)',
    (_, palette) => {
      expect(refusedFields(withMotif({ palette }))).toEqual([
        'motifs kawung palette',
      ]);
    },
  );

  it.each(['#ffd66e', '--gold', 'Gold', 'rgb(0 0 0)'])(
    'refuses %s in a palette, which holds token names',
    (colour) => {
      expect(
        refusedFields(withMotif({ palette: ['bg', colour, 'gold'] })),
      ).toEqual(['motifs kawung palette.1']);
    },
  );

  it('asks no label audit of a claude-checked name of four words', () => {
    const review = {
      ...enId.motifs[0]?.review,
      status: 'claude-checked',
      sources: ['a', 'b'],
      backTranslation: 'Four words of name',
    };
    expect(
      refusedFields(withMotif({ name: 'Four words of name', review })),
    ).toEqual([]);
  });
});

describe('no restricted design ships (#110 AC2)', () => {
  it('passes the minimal pack, judging its one motif', () => {
    expect(check(enId, DESIGNS).message).toBe(
      'restricted designs: 1 judged, 0 refused',
    );
  });

  it.each([
    ['Dot painting', 'dot paint'],
    ['DOT-PAINTED ground', 'dot paint'],
    ['Aboriginal bark art', 'aboriginal'],
    ['Dreaming tracks', 'dreaming'],
    ['Wandjina figures', 'wandjina'],
    ['Tjurunga stones', 'tjurunga'],
    ['Churinga stones', 'churinga'],
    ['Tā moko', 'ta moko'],
    ['Sand painting', 'sand paint'],
    ['Sandpainting', 'sandpaint'],
    ['Songket pucuk rebung', 'pucuk rebung'],
    ['Sacred knot', 'sacred'],
    ['Ceremonial cloth', 'ceremonial'],
  ])('refuses the name %s', (name, term) => {
    expect(check(withMotif({ name }), DESIGNS).errors).toEqual([
      {
        kind: 'motifs',
        item: 'kawung',
        field: 'name',
        message: `motifs kawung: name is a restricted design (${term}): ${name}`,
      },
    ]);
  });

  it('refuses a restricted tradition, naming the field', () => {
    const planted = withMotif({ tradition: 'Aboriginal dot painting' });
    expect(check(planted, DESIGNS).errors.map(({ field }) => field)).toEqual([
      'tradition',
    ]);
  });

  it('matches from the start of a word, so a longer word is not refused', () => {
    expect(
      check(withMotif({ name: 'Polkadot paint' }), DESIGNS).errors,
    ).toEqual([]);
  });
});

describe('every motif is used, and every one used exists (#110 AC4)', () => {
  it('refuses a motif placed in no region', () => {
    expect(
      check(withMotif({ region: 'bali' }), REFERENCES).errors,
    ).toContainEqual({
      kind: 'motifs',
      item: 'kawung',
      field: 'region',
      message: 'motifs kawung: region names no region: bali',
    });
  });

  it('refuses a region using a motif that does not exist', () => {
    const planted = withMotif(
      {},
      {
        regions: [{ id: 'jawa', country: 'id', motifs: ['kawung', 'nowhere'] }],
      },
    );
    expect(check(planted, REFERENCES).errors).toEqual([
      {
        kind: 'regions',
        item: 'jawa',
        field: 'motifs',
        message: 'regions jawa: motifs names no motif in jawa: nowhere',
      },
    ]);
  });

  it('refuses a region using another region’s motif', () => {
    const planted = withMotif(
      { region: 'bali' },
      {
        regions: [
          { id: 'jawa', country: 'id', motifs: ['kawung'] },
          { id: 'bali', country: 'id', motifs: [] },
        ],
      },
    );
    expect(check(planted, REFERENCES).errors.map(({ item }) => item)).toEqual([
      'jawa',
      'kawung',
    ]);
  });

  it('refuses a motif its region does not use', () => {
    const planted = withMotif(
      {},
      { regions: [{ id: 'jawa', country: 'id', motifs: [] }] },
    );
    expect(check(planted, REFERENCES).errors).toEqual([
      {
        kind: 'motifs',
        item: 'kawung',
        field: 'id',
        message: 'motifs kawung: its region does not use it',
      },
    ]);
  });
});
