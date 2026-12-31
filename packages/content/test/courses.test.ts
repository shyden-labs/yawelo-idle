import { describe, expect, it } from 'vitest';
import enId from '../courses/en-id.json' with { type: 'json' };
import idEn from '../courses/id-en.json' with { type: 'json' };
import { resolveCourse } from '@yawelo-idle/core';
import {
  buildCourse,
  CONTENT_KINDS,
  loadCourse,
  OPENING_STEPS,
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
    wordless: [],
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

/** What each course's first region holds, in the order it is played. */
const REGION_ONE = [
  {
    id: 'en-id',
    json: enId,
    region: 'jawa',
    destinations: ['Jakarta', 'Bandung', 'Yogyakarta', 'Surabaya'],
    encounters: [
      ['Warung chat', 1, ['food', 'greetings']],
      ['Angkot ride', 2, ['transport']],
      ['Pasar haggling', 3, ['market', 'numbers']],
      ['Kondangan', 4, ['family', 'ceremony']],
      ['Ojek ride', 5, ['transport', 'numbers']],
      ['Becak ride', 6, ['transport', 'greetings']],
    ],
  },
  {
    id: 'id-en',
    json: idEn,
    region: 'england',
    destinations: ['London', 'York', 'Bath', 'Manchester'],
    encounters: [
      ['Basa-basi di kafe', 1, ['food', 'greetings']],
      ['Naik bus', 2, ['transport']],
      ['Lapak di pasar', 3, ['market', 'numbers']],
      ['Kuis di pub', 4, ['numbers', 'food']],
      ['Naik kereta', 5, ['transport', 'numbers']],
      ['Pesta pernikahan', 6, ['family', 'ceremony']],
    ],
  },
] as const;

describe.each(REGION_ONE)(
  'region 1 of $id (#111, #116)',
  ({ json, region, destinations, encounters }) => {
    const course = loaded(json);

    it('sails its four destinations in order (AC1)', () => {
      expect(course.destinations.map(({ name }) => name)).toEqual(destinations);
    });

    it('holds one Encounter per tier, with its tags (AC2)', () => {
      expect(
        course.encounters.map(({ name, tier, tags }) => [name, tier, tags]),
      ).toEqual(encounters);
    });

    it('puts every one of them in the region', () => {
      const placed = [...course.destinations, ...course.encounters];
      expect(new Set(placed.map((item) => item.region))).toEqual(
        new Set([region]),
      );
    });
  },
);

/** Each course's opening lines (en-id #115, id-en #120), each opening on its tap word. */
const OPENINGS = [
  { id: 'en-id', json: enId, firstPhrase: 'Selamat pagi!', tap: /\bTap it\b/ },
  { id: 'id-en', json: idEn, firstPhrase: 'Good morning!', tap: /\bKetuk\b/ },
] as const;

describe.each(OPENINGS)(
  'the first 30 minutes of $id (#115, #120)',
  ({ json, firstPhrase, tap }) => {
    const course = loaded(json);

    it('tell one line per step, in the order the steps unfold (AC1, AC4)', () => {
      expect(course.story.map(({ step }) => step)).toEqual([...OPENING_STEPS]);
    });

    it('are eight lines, each with its own id', () => {
      expect(new Set(course.story.map(({ id }) => id)).size).toBe(8);
    });

    it('open on the first phrase, taken in by a tap (AC3)', () => {
      const [first] = course.story;
      expect(first?.text).toContain(firstPhrase);
      expect(first?.text).toMatch(tap);
    });
  },
);

/** Each course's name for each layer currency (#1368 AC5). */
const CURRENCIES = [
  { id: 'en-id', json: enId, souvenirs: 'Oleh-oleh' },
  { id: 'id-en', json: idEn, souvenirs: 'Souvenirs' },
] as const;

describe.each(CURRENCIES)(
  "$id's layer currencies (#1368 AC5)",
  ({ json, souvenirs }) => {
    it(`names the homecoming's souvenirs "${souvenirs}", once`, () => {
      expect(loaded(json).currencies.map(({ id, name }) => [id, name])).toEqual(
        [['souvenirs', souvenirs]],
      );
    });
  },
);

/**
 * Every kind of prize at every rarity, in each course (#1515 AC2), so every
 * lottery draw and every shard drop finds an item. The words are the layered
 * prestige spec's (§4.3 kinds; §5 and §7 rarities, 5, 10 or 20 shards).
 */
const PRIZE_SLOTS = COURSES.flatMap(({ id, json }) =>
  ['cosmetic', 'title', 'badge', 'collectible', 'boost'].flatMap((kind) =>
    ['common', 'rare', 'super-rare'].map((rarity) => ({
      course: id,
      json,
      kind,
      rarity,
    })),
  ),
);

describe.each(PRIZE_SLOTS)(
  '$course prizes (#1515 AC2)',
  ({ json, kind, rarity }) => {
    it(`has a ${rarity} ${kind}`, () => {
      const prizes = loaded(json).prizes.filter(
        (prize) => prize.kind === kind && prize.rarity === rarity,
      );
      expect(prizes.length).toBeGreaterThan(0);
    });
  },
);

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

/** The words each destination teaches so far, and how many sit at each level. */
const WORDS = [
  {
    id: 'en-id',
    json: enId,
    perDestination: [38, 37, 38, 37],
    perLevel: { A1: 139, A2: 11 },
  },
  {
    id: 'id-en',
    json: idEn,
    perDestination: [38, 37, 38, 37],
    perLevel: { A1: 144, A2: 6 },
  },
] as const;

describe.each(WORDS)(
  'the words of $id region 1 (#112, #113, #117, #118)',
  ({ json, perDestination, perLevel }) => {
    const course = loaded(json);
    const { destinations, cultureCards } = course;
    const picked = new Set(destinations.flatMap((each) => each.lexicon));
    const lexicon = course.lexicon.filter(({ id }) => picked.has(id));

    it('are shared out by destination', () => {
      expect(destinations.map((each) => each.lexicon.length)).toEqual(
        perDestination,
      );
    });

    it('are each picked up once, then the phrase packs’ words, in the order they are listed', () => {
      expect([
        ...destinations.flatMap((each) => each.lexicon),
        ...cultureCards.flatMap((each) => each.phrasePack),
      ]).toEqual(course.lexicon.map(({ id }) => id));
    });

    it('start at A1 and never step back a level', () => {
      const levels = lexicon.map(({ cefr }) => cefr);
      expect(levels[0]).toBe('A1');
      expect(levels).toEqual([...levels].sort());
    });

    it('are mostly A1', () => {
      const counts: Record<string, number> = {};
      for (const { cefr } of lexicon) counts[cefr] = (counts[cefr] ?? 0) + 1;
      expect(counts).toEqual(perLevel);
    });

    it('each rest on two sources from different sites', () => {
      const sites = lexicon.map(({ id, review }) => [
        id,
        new Set(review.sources.map((source) => source.split('/')[2])).size,
      ]);
      expect(sites.filter(([, count]) => count !== 2)).toEqual([]);
    });

    it('each say in a label audit which sense was checked', () => {
      expect(
        lexicon
          .filter(({ review }) => review.labelAudit === null)
          .map(({ id }) => id),
      ).toEqual([]);
    });
  },
);

/** The words an Encounter's tag must be carried by, so its boost is felt. */
const WORDS_PER_TAG = 3;

/** Every Encounter tag of both courses, one test each. */
const TAGS = COURSES.flatMap(({ id, json }) => {
  const course = loaded(json);
  return [...new Set(course.encounters.flatMap(({ tags }) => tags))].map(
    (tag) => ({ id, tag, course }),
  );
});

describe.each(TAGS)(
  'the Encounter tag $tag of $id (#113, #118)',
  ({ tag, course }) => {
    it('is carried by at least three words', () => {
      expect(
        course.lexicon.filter(({ tags }) => tags.includes(tag)).length,
      ).toBeGreaterThanOrEqual(WORDS_PER_TAG);
    });
  },
);

/** The culture cards of each course's first region. */
const CARDS = [
  {
    id: 'en-id',
    json: enId,
    sets: {
      'foods-of-jawa': 5,
      'crafts-of-jawa': 3,
      'days-out-in-jawa': 4,
    },
    kinds: { food: 5, custom: 3, motif: 1, place: 2, festival: 1 },
  },
  {
    id: 'id-en',
    json: idEn,
    sets: {
      'foods-of-england': 5,
      'everyday-england': 3,
      'days-out-in-england': 4,
    },
    kinds: { food: 5, custom: 3, motif: 1, place: 2, festival: 1 },
  },
] as const;

describe.each(CARDS)(
  'the culture cards of $id region 1 (#114, #119)',
  ({ json, sets, kinds }) => {
    const { cultureCards, cardSets, lexicon } = loaded(json);
    const tally = (names: readonly string[]): Record<string, number> => {
      const counts: Record<string, number> = {};
      for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
      return counts;
    };

    it('are twelve, across the five kinds (AC1, AC6)', () => {
      expect(tally(cultureCards.map(({ kind }) => kind))).toEqual(kinds);
    });

    it('fill every set, one of them with five (AC2)', () => {
      expect(tally(cultureCards.map(({ setId }) => setId))).toEqual(sets);
      expect(cardSets.map(({ id }) => id)).toEqual(Object.keys(sets));
    });

    it('each teach three words of their own (AC1)', () => {
      const words = cultureCards.flatMap(({ phrasePack }) => phrasePack);
      expect(cultureCards.map(({ phrasePack }) => phrasePack.length)).toEqual(
        cultureCards.map(() => 3),
      );
      expect(new Set(words).size).toBe(words.length);
    });

    it('each teach words on a tag the card pays on', () => {
      const tagsOf = new Map(lexicon.map(({ id, tags }) => [id, tags]));
      expect(
        cultureCards.flatMap(({ id, tags, phrasePack }) =>
          phrasePack.some((word) =>
            tagsOf.get(word)?.some((tag) => tags.includes(tag)),
          )
            ? []
            : [id],
        ),
      ).toEqual([]);
    });

    it('pay the bonuses the pacing bots are tuned on', () => {
      expect(new Set(cultureCards.map(({ bonus }) => bonus))).toEqual(
        new Set([0.05]),
      );
      expect(new Set(cardSets.map(({ bonus }) => bonus))).toEqual(
        new Set([0.25]),
      );
    });
  },
);
