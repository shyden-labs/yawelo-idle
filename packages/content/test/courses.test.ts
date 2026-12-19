import { describe, expect, it } from 'vitest';
import enId from '../courses/en-id.json' with { type: 'json' };
import idEn from '../courses/id-en.json' with { type: 'json' };
import { resolveCourse } from '@yawelo-idle/core';
import {
  buildCourse,
  CONTENT_KINDS,
  loadCourse,
  projectCourse,
  type CoursePack,
} from '../src/index';

/** The real courses (#110): region 1's motif records, each with its evidence. */

const loaded = (json: unknown): CoursePack => {
  const result = loadCourse(json);
  if (!result.ok)
    throw new Error(result.errors.map(({ message }) => message).join('\n'));
  return result.course;
};

const COURSES = [
  {
    id: 'en-id',
    json: enId,
    region: 'jawa',
    motifs: ['kawung', 'parang', 'mega-mendung', 'truntum', 'songket'],
    // Encounters land before the words that carry their tags (#112, #113).
    wordless: [
      'food',
      'greetings',
      'transport',
      'market',
      'numbers',
      'family',
      'ceremony',
    ],
  },
  {
    id: 'id-en',
    json: idEn,
    region: 'england',
    motifs: ['tartan', 'knotwork', 'quilt-block'],
    wordless: [],
  },
] as const;

describe.each(COURSES)(
  'the $id course',
  ({ id, json, region, motifs, wordless }) => {
    it('loads, and is refused only for tags no word carries yet', () => {
      const built = buildCourse(loaded(json));
      const waits = (built.ok ? [] : built.refusals).map(({ error }) => ({
        kind: error.kind,
        field: error.field,
        tag: error.message.split(' ').at(-1),
      }));
      expect(
        waits.filter(
          ({ kind, field }) => kind !== 'encounters' || field !== 'tags',
        ),
      ).toEqual([]);
      expect([...new Set(waits.map(({ tag }) => tag))]).toEqual(wordless);
    });

    it('loads into core', () => {
      const course = resolveCourse(projectCourse(loaded(json)));
      expect(course.regions.map((each) => each.id)).toEqual([region]);
    });

    it('is named for its languages', () => {
      const { id: named, sourceLang, targetLang } = loaded(json);
      expect([named, `${sourceLang}-${targetLang}`]).toEqual([id, id]);
    });

    it('holds exactly region 1’s motifs', () => {
      expect(
        loaded(json).motifs.map((motif) => [motif.id, motif.region]),
      ).toEqual(motifs.map((motif) => [motif, region]));
    });

    it('is refused once a motif loses its sourceNote (AC5)', () => {
      const planted: unknown = JSON.parse(
        JSON.stringify({
          ...json,
          motifs: json.motifs.map((motif, index) =>
            // Undefined is left out of the JSON.
            index === 0 ? { ...motif, sourceNote: undefined } : motif,
          ),
        }),
      );
      const result = loadCourse(planted);
      expect(result.ok ? [] : result.errors.map(({ field }) => field)).toEqual([
        'sourceNote',
      ]);
    });

    it('is refused once a motif is renamed to a restricted design (AC5)', () => {
      const course = loaded(json);
      const built = buildCourse({
        ...course,
        motifs: course.motifs.map((motif, index) =>
          index === 0 ? { ...motif, name: 'Dot painting' } : motif,
        ),
      });
      expect(
        built.ok
          ? []
          : built.refusals.map(({ gate, error }) => [gate, error.item]),
      ).toContainEqual(['structure', motifs[0]]);
    });
  },
);

describe('Jawa’s destinations and Encounters (#111)', () => {
  const jawa = loaded(enId);

  it('sails Jakarta, Bandung, Yogyakarta, Surabaya, in that order (AC1)', () => {
    expect(jawa.destinations.map(({ name }) => name)).toEqual([
      'Jakarta',
      'Bandung',
      'Yogyakarta',
      'Surabaya',
    ]);
  });

  it('holds one Encounter per tier, with its tags (AC2)', () => {
    expect(
      jawa.encounters.map(({ name, tier, tags }) => [name, tier, tags]),
    ).toEqual([
      ['Warung chat', 1, ['food', 'greetings']],
      ['Angkot ride', 2, ['transport']],
      ['Pasar haggling', 3, ['market', 'numbers']],
      ['Kondangan', 4, ['family', 'ceremony']],
      ['Ojek ride', 5, ['transport', 'numbers']],
      ['Becak ride', 6, ['transport', 'greetings']],
    ]);
  });

  it('puts every one of them in Jawa', () => {
    expect(
      new Set(
        [...jawa.destinations, ...jawa.encounters].map(({ region }) => region),
      ),
    ).toEqual(new Set(['jawa']));
  });
});

/** Every content item of both courses, one test each. */
const RECORDS = COURSES.flatMap(({ id, json }) => {
  const course = loaded(json);
  return CONTENT_KINDS.flatMap((kind) =>
    course[kind].map((item) => ({ course: id, kind, item })),
  );
});

describe.each(RECORDS)('$course $kind $item.id', ({ item }) => {
  it('cites two or more pages, each on its own site', () => {
    const { sources } = item.review;
    expect(sources.length).toBeGreaterThanOrEqual(2);
    expect(new Set(sources.map((url) => url.split('/')[2])).size).toBe(
      sources.length,
    );
  });

  it('is claude-checked', () => {
    expect(item.review.status).toBe('claude-checked');
  });
});

describe('the two patterns the Yogyakarta palace lists (Shyden, 2026-12-19)', () => {
  it.each(['kawung', 'parang'])(
    '%s states the palace’s rule and why the game may use it',
    (id) => {
      const note = enId.motifs.find((motif) => motif.id === id)?.sourceNote;
      expect(note).toMatch(/Yogyakarta palace/);
      expect(note).toMatch(/only inside the palace/);
      expect(note).toMatch(/not to the public/);
    },
  );
});
