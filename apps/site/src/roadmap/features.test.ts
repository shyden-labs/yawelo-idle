import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEATURES, type Milestone } from './features';

/**
 * Every stage has its approved features in both languages (#1068 AC5), and
 * every line is one the evidence file read back (content rule, D18).
 */
const MILESTONES: Milestone[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const read = (path: string): string =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const EVIDENCE = [
  read('docs/translations/2026-11-22-roadmap-map-id.md'),
  read('docs/translations/2026-12-27-roadmap-cards-homecoming-id.md'),
].join('\n');

describe.each(['en', 'id'] as const)('the %s features (#1068)', (locale) => {
  it.each(MILESTONES)('gives milestone %i at least one line', (milestone) => {
    expect(FEATURES[locale][milestone].length).toBeGreaterThan(0);
  });

  it.each(
    MILESTONES.flatMap((milestone) =>
      FEATURES[locale][milestone].map((line) => [milestone, line] as const),
    ),
  )(
    'takes milestone %i’s line %j from the evidence file',
    (_milestone, line) => {
      expect(EVIDENCE).toContain(`| ${line} `);
    },
  );
});

describe('the shared first line (#1068)', () => {
  it('gives Shipyard and The engine the same line', () => {
    expect(FEATURES.en[0]).toEqual(FEATURES.en[1]);
    expect(FEATURES.id[0]).toEqual(FEATURES.id[1]);
  });
});

interface Course {
  readonly cultureCards: readonly {
    readonly id: string;
    readonly name: string;
    readonly region: string;
  }[];
  readonly currencies: readonly {
    readonly id: string;
    readonly name: string;
  }[];
}
const course = (id: 'en-id' | 'id-en'): Course =>
  JSON.parse(read(`packages/content/courses/${id}.json`)) as Course;
const card = (of: Course, id: string) => {
  const found = of.cultureCards.find((each) => each.id === id);
  if (found === undefined) throw new Error(`no culture card ${id}`);
  return found;
};
const souvenirs = (of: Course): string => {
  const found = of.currencies.find((each) => each.id === 'souvenirs');
  if (found === undefined) throw new Error('no souvenirs currency');
  return found.name;
};

describe('the culture cards line (#1320)', () => {
  const learningIndonesian = course('en-id');
  const learningEnglish = course('id-en');

  it.each(['en', 'id'] as const)(
    'in %s, names two real Java cards and two real England cards on The voyage',
    (locale) => {
      const line = FEATURES[locale][3].find((each) =>
        each.includes(card(learningIndonesian, 'gudeg').name),
      );
      expect({
        line: line !== undefined,
        names: [
          card(learningIndonesian, 'gudeg'),
          card(learningIndonesian, 'angklung'),
          card(learningEnglish, 'fish-and-chips'),
          card(learningEnglish, 'bonfire-night'),
        ].map((each) => [each.region, line?.includes(each.name)]),
      }).toEqual({
        line: true,
        names: [
          ['jawa', true],
          ['jawa', true],
          ['england', true],
          ['england', true],
        ],
      });
    },
  );
});

describe('the homecoming line (#1410)', () => {
  it.each([
    ['en', 'en-id'],
    ['id', 'id-en'],
  ] as const)(
    'in %s, names the souvenirs as the %s course calls them, with the finale',
    (locale, id) => {
      const name = souvenirs(course(id));
      expect(
        FEATURES[locale][6].filter((each) => each.includes(name)),
      ).toHaveLength(1);
    },
  );
  it.each([
    ['en-id', 'en-id'],
    ['id-en', 'id-en'],
  ] as const)(
    'reads the %s souvenirs’ name from the course file, never typing it (#1410 AC1)',
    (id) => {
      expect(read('apps/site/src/roadmap/features.ts')).not.toContain(
        souvenirs(course(id)),
      );
    },
  );
});
