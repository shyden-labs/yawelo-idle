import { describe, expect, it } from 'vitest';
import { byCodeUnit, resolveCourse } from '@yawelo-idle/core';
import { syntheticCourseData } from '@yawelo-idle/core/fixtures/synthetic-course';
import enId from './fixtures/en-id.min.json' with { type: 'json' };
import idEn from './fixtures/id-en.min.json' with { type: 'json' };
import { packOf } from './fixtures/synthetic-pack';
import {
  loadCourse,
  projectCourse,
  ProjectionError,
  type CoursePack,
} from '../src/index';

/** A loaded pack, or the loader's own reasons. */
const loaded = (json: unknown): CoursePack => {
  const result = loadCourse(json);
  if (!result.ok)
    throw new Error(result.errors.map(({ message }) => message).join('\n'));
  return result.course;
};

/** The reasons `projectCourse` refused a pack. */
const refusal = (course: CoursePack) => {
  try {
    projectCourse(course);
  } catch (error) {
    if (error instanceof ProjectionError) return error.errors;
    throw error;
  }
  throw new Error('expected a refusal, and the pack projected');
};

const SEED = 7;

describe('projectCourse (#462 AC2, AC3)', () => {
  it('gives back core’s synthetic course from its pack, its tags sorted', () => {
    const course = syntheticCourseData(SEED);
    expect(projectCourse(loaded(packOf(course)))).toEqual({
      ...course,
      tags: course.tags.toSorted(byCodeUnit),
    });
  });

  it('keeps regions, and the items in them, in pack order', () => {
    const course = syntheticCourseData(SEED);
    const pack = loaded(packOf(course));
    const turned = projectCourse({
      ...pack,
      regions: pack.regions.toReversed(),
      encounters: pack.encounters.toReversed(),
    });
    expect(
      turned.regions.map(({ id, encounters }) => [
        id,
        encounters.map((encounter) => encounter.id),
      ]),
    ).toEqual(
      course.regions
        .toReversed()
        .map(({ id, encounters }) => [
          id,
          encounters.map((encounter) => encounter.id).toReversed(),
        ]),
    );
  });

  it('lists every tag used once, sorted, whichever kind uses it', () => {
    const pack = loaded(enId);
    const course = projectCourse({
      ...pack,
      encounters: pack.encounters.map((encounter) => ({
        ...encounter,
        tags: ['market', 'home'],
      })),
      cultureCards: pack.cultureCards.map((card) => ({
        ...card,
        tags: ['craft'],
      })),
    });
    expect(course.tags).toEqual(['craft', 'home', 'market']);
  });
});

describe('the minimal packs play (#462 AC5)', () => {
  it.each([
    ['en-id', enId],
    ['id-en', idEn],
  ])('%s projects into a course core can price', (id, json) => {
    const course = resolveCourse(projectCourse(loaded(json)));
    expect(course.id).toBe(id);
    expect(course.regions.map(({ encounters }) => encounters.length)).toEqual([
      1,
    ]);
  });
});

/** The minimal pack, every item of one kind changed, through the loader. */
const edited = (
  kind:
    | 'destinations'
    | 'encounters'
    | 'cardSets'
    | 'cultureCards'
    | 'grammarNodes',
  change: object,
): CoursePack => {
  const items: readonly object[] = enId[kind];
  return loaded({
    ...enId,
    [kind]: items.map((item) => ({ ...item, ...change })),
  });
};

describe('a reference that resolves to nothing is refused (#462 AC4)', () => {
  it.each([
    ['destinations', 'yogyakarta', 'region', { region: 'nowhere' }],
    [
      'destinations',
      'yogyakarta',
      'lexicon',
      { lexicon: ['rumah', 'nowhere'] },
    ],
    ['encounters', 'market', 'region', { region: 'nowhere' }],
    ['cultureCards', 'batik', 'region', { region: 'nowhere' }],
    ['cultureCards', 'batik', 'setId', { setId: 'nowhere' }],
    ['cultureCards', 'batik', 'phrasePack', { phrasePack: ['nowhere'] }],
    ['grammarNodes', 'ber-', 'region', { region: 'nowhere' }],
    ['grammarNodes', 'ber-', 'roots', { roots: ['nowhere'] }],
    ['grammarNodes', 'ber-', 'derived', { derived: ['nowhere'] }],
  ] as const)('%s %s: %s', (kind, item, field, change) => {
    expect(refusal(edited(kind, change))).toContainEqual({
      kind,
      item,
      field,
      message: expect.stringContaining('nowhere') as unknown,
    });
  });

  it('cardSets crafts: region', () => {
    expect(refusal(edited('cardSets', { region: 'nowhere' }))).toContainEqual({
      kind: 'cardSets',
      item: 'crafts',
      field: 'region',
      message: expect.stringContaining('nowhere') as unknown,
    });
  });

  it('a card whose set belongs to another region', () => {
    const pack = loaded(enId);
    expect(
      refusal({
        ...pack,
        regions: [...pack.regions, { id: 'bali', country: 'id', motifs: [] }],
        cardSets: pack.cardSets.map((set) => ({ ...set, region: 'bali' })),
      }),
    ).toEqual([
      {
        kind: 'cultureCards',
        item: 'batik',
        field: 'setId',
        message: 'cultureCards batik: setId names no card set in jawa: crafts',
      },
    ]);
  });

  it('a town card whose town is no destination of its region (#1375 AC1)', () => {
    const pack = loaded(enId);
    expect(
      refusal({
        ...pack,
        regions: [...pack.regions, { id: 'bali', country: 'id', motifs: [] }],
        destinations: pack.destinations.map((destination) => ({
          ...destination,
          region: 'bali',
        })),
        cultureCards: pack.cultureCards.map((card) => ({
          ...card,
          scope: { kind: 'town' as const, town: 'yogyakarta' },
        })),
      }),
    ).toContainEqual({
      kind: 'cultureCards',
      item: 'batik',
      field: 'scope.town',
      message:
        'cultureCards batik: scope.town names no destination in jawa: yogyakarta',
    });
  });

  it('a word no destination, card or grammar node teaches', () => {
    expect(refusal(edited('destinations', { lexicon: [] }))).toEqual([
      {
        kind: 'lexicon',
        item: 'rumah',
        field: 'id',
        message:
          'lexicon rumah: no destination, culture card or grammar node teaches it',
      },
    ]);
  });

  it('names every problem at once', () => {
    const pack = edited('encounters', { region: 'nowhere' });
    expect(
      refusal({
        ...pack,
        cultureCards: pack.cultureCards.map((card) => ({
          ...card,
          phrasePack: ['nowhere'],
        })),
      }).map(({ kind, field }) => [kind, field]),
    ).toEqual([
      ['encounters', 'region'],
      ['cultureCards', 'phrasePack'],
    ]);
  });
});
