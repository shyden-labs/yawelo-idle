import { describe, expect, it } from 'vitest';
import enId from '../courses/en-id.json' with { type: 'json' };
import idEn from '../courses/id-en.json' with { type: 'json' };
import { buildCourse, loadCourse, type CoursePack } from '../src/index';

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
  },
  {
    id: 'id-en',
    json: idEn,
    region: 'england',
    motifs: ['tartan', 'knotwork', 'quilt-block'],
  },
] as const;

describe.each(COURSES)('the $id course', ({ id, json, region, motifs }) => {
  it('loads and passes every build gate', () => {
    const built = buildCourse(loaded(json));
    expect(built.ok ? [] : built.refusals).toEqual([]);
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
    ).toEqual([['structure', motifs[0]]]);
  });
});

/** Every motif record of both courses, one test each. */
const RECORDS = COURSES.flatMap(({ id, json }) =>
  json.motifs.map((motif) => ({ course: id, motif })),
);

describe.each(RECORDS)('$course $motif.id', ({ motif }) => {
  it('cites two or more pages, each on its own site', () => {
    const { sources } = motif.review;
    expect(sources.length).toBeGreaterThanOrEqual(2);
    expect(new Set(sources.map((url) => url.split('/')[2])).size).toBe(
      sources.length,
    );
  });

  it('is claude-checked', () => {
    expect(motif.review.status).toBe('claude-checked');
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
