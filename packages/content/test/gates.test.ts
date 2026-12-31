import { describe, expect, it } from 'vitest';
import enId from './fixtures/en-id.min.json' with { type: 'json' };
import idEn from './fixtures/id-en.min.json' with { type: 'json' };
import {
  buildCourse,
  loadCourse,
  needsDisclosure,
  shipErrors,
  structureChecks,
  type CoursePack,
  type StructureCheck,
} from '../src/index';

/**
 * The ship gates over every content kind (#922; spec §5.5): an Encounter tag
 * no word carries, a kind with no review block, and an id that resolves to
 * nothing. Each is planted in the minimal pack, which passes them all.
 */

type Kind =
  | 'destinations'
  | 'encounters'
  | 'grammarNodes'
  | 'cultureCards'
  | 'motifs'
  | 'story';
type Json = Record<string, unknown>;

/** The minimal pack as JSON, the one item of a kind changed. */
const packWith = (kind: Kind, change: Json): unknown => {
  const items: readonly object[] = enId[kind];
  // Through JSON, so a field changed to undefined is a field left out.
  return JSON.parse(
    JSON.stringify({
      ...enId,
      [kind]: items.map((item) => ({ ...item, ...change })),
    }),
  ) as unknown;
};

const loaded = (json: unknown): CoursePack => {
  const result = loadCourse(json);
  if (!result.ok)
    throw new Error(result.errors.map(({ message }) => message).join('\n'));
  return result.course;
};

const check = (json: unknown, name: string): StructureCheck => {
  const found = structureChecks(loaded(json)).find(
    (each) => each.name === name,
  );
  if (found === undefined) throw new Error(`no check named ${name}`);
  return found;
};

const review = (status: string) => ({ ...enId.story[0]?.review, status });

/** A `claude-checked` block with the evidence spec §5.2 asks of it. */
const checkedReview = {
  ...review('claude-checked'),
  sources: ['kbbi:rumah', 'wiktionary:rumah'],
  backTranslation: 'house',
  labelAudit: 'One sense.',
};

const TAGS = 'Encounter tags';
const REFERENCES = 'references';

describe('every Encounter tag is carried by a word (#922 AC1)', () => {
  it('passes the minimal pack, judging its one tag', () => {
    expect(check(enId, TAGS).message).toBe(
      'Encounter tags: 1 judged, 0 refused',
    );
  });

  it('refuses a tag no word carries, naming the Encounter and the tag', () => {
    const planted = packWith('encounters', { tags: ['home', 'sailing'] });
    expect(check(planted, TAGS)).toEqual({
      name: TAGS,
      judged: 2,
      errors: [
        {
          kind: 'encounters',
          item: 'market',
          field: 'tags',
          message: 'encounters market: no word carries the tag sailing',
        },
      ],
      message: 'Encounter tags: 2 judged, 1 refused',
    });
  });
});

const KINDS: readonly (readonly [Kind, string])[] = [
  ['destinations', 'yogyakarta'],
  ['encounters', 'market'],
  ['grammarNodes', 'ber-'],
  ['cultureCards', 'batik'],
  ['motifs', 'kawung'],
  ['story', 'arrival'],
];

/** The kinds whose name a player reads. */
const NAMED: ReadonlySet<Kind> = new Set([
  'destinations',
  'encounters',
  'cultureCards',
  'motifs',
]);

describe('every content kind carries a review block (#922 AC2)', () => {
  it.each(KINDS)('refuses %s with no block, naming %s', (kind, item) => {
    const result = loadCourse(packWith(kind, { review: undefined }));
    expect(
      result.ok
        ? []
        : result.errors.map((error) => [error.kind, error.item, error.field]),
    ).toEqual([[kind, item, 'review']]);
  });

  it.each(KINDS)('never ships draft %s, naming %s', (kind, item) => {
    const course = loaded(packWith(kind, { review: review('draft') }));
    expect(shipErrors(course)).toContainEqual({
      kind,
      item,
      field: 'review.status',
      message: `${kind} ${item}: review.status is draft, which never ships`,
    });
  });

  it.each(KINDS)(
    'refuses claude-checked %s with no evidence, naming %s',
    (kind, item) => {
      const result = loadCourse(
        packWith(kind, { review: review('claude-checked') }),
      );
      expect(
        result.ok
          ? []
          : result.errors.map((error) => [error.kind, error.item, error.field]),
      ).toEqual([
        [kind, item, 'review.sources'],
        [kind, item, 'review.backTranslation'],
        // A name is a label of three words or fewer (#110, #111).
        ...(NAMED.has(kind) ? [[kind, item, 'review.labelAudit']] : []),
      ]);
    },
  );

  it.each(KINDS)('discloses claude-checked %s', (kind) => {
    const checked = { ...loaded(enId), lexicon: [] };
    expect(needsDisclosure(checked)).toBe(false);
    const { [kind]: items } = loaded(packWith(kind, { review: checkedReview }));
    expect(needsDisclosure({ ...checked, [kind]: items })).toBe(true);
  });
});

describe('every reference resolves (#922 AC3)', () => {
  it.each([
    ['en-id', enId],
    ['id-en', idEn],
  ])('passes %s, saying how many it judged', (_id, json) => {
    expect(check(json, REFERENCES).message).toBe(
      'references: 12 judged, 0 refused',
    );
  });

  it.each([
    ['cultureCards', 'batik', 'phrasePack', { phrasePack: ['nowhere'] }],
    ['grammarNodes', 'ber-', 'roots', { roots: ['nowhere'] }],
    ['destinations', 'yogyakarta', 'lexicon', { lexicon: ['nowhere'] }],
    ['encounters', 'market', 'region', { region: 'nowhere' }],
  ] as const)(
    'refuses a dangling id: %s %s %s',
    (kind, item, field, change) => {
      expect(check(packWith(kind, change), REFERENCES).errors).toEqual([
        {
          kind,
          item,
          field,
          message: expect.stringMatching(/: nowhere$/) as unknown,
        },
      ]);
    },
  );

  it('stops the build at the structure gate', () => {
    const result = buildCourse(
      loaded(packWith('cultureCards', { phrasePack: ['nowhere'] })),
    );
    expect(result.ok ? [] : result.refusals).toContainEqual({
      gate: 'structure',
      error: {
        kind: 'cultureCards',
        item: 'batik',
        field: 'phrasePack',
        message: 'cultureCards batik: phrasePack names no word: nowhere',
      },
    });
  });
});
