/**
 * Register labels (#380; spec D19): how formal each sense is, and the guards
 * that keep a course honest about it. `structureChecks` runs them.
 */
import { COARSE_WORDS } from './coarse-words.ts';
import type { CoursePack, LexiconEntry, LoadError } from './index.ts';

type Language = CoursePack['targetLang'];

/** What a guard judged, and what it refused. */
export interface Judged {
  readonly judged: number;
  readonly errors: readonly LoadError[];
}

/** An everyday word and the form people say among friends. */
export interface EverydayPair {
  readonly standard: string;
  readonly informal: string;
  /** Two sources that each give the informal form (D18). */
  readonly sources: readonly string[];
}

/** The pairs a course shows side by side from region 1, by target language. */
export const EVERYDAY_PAIRS: Readonly<
  Record<Language, readonly EverydayPair[]>
> = {
  id: [
    {
      standard: 'tidak',
      informal: 'nggak',
      sources: [
        'https://en.wiktionary.org/wiki/nggak',
        'https://kbbi.kemendikdasmen.go.id/entri/enggak',
      ],
    },
    {
      standard: 'sudah',
      informal: 'udah',
      sources: [
        'https://en.wiktionary.org/wiki/udah',
        'https://kbbi.kemendikdasmen.go.id/entri/udah',
      ],
    },
    {
      standard: 'saya',
      informal: 'aku',
      sources: [
        'https://en.wiktionary.org/wiki/aku',
        'https://kbbi.kemendikdasmen.go.id/entri/aku',
      ],
    },
    {
      standard: 'belum',
      informal: 'belom',
      sources: [
        'https://en.wiktionary.org/wiki/belom',
        'https://en.wikipedia.org/wiki/Indonesian_slang',
      ],
    },
    {
      standard: 'bagaimana',
      informal: 'gimana',
      sources: [
        'https://en.wiktionary.org/wiki/gimana',
        'https://id.wiktionary.org/wiki/gimana',
      ],
    },
    {
      standard: 'mengapa',
      informal: 'kenapa',
      sources: [
        'https://en.wiktionary.org/wiki/kenapa',
        'https://kbbi.kemendikdasmen.go.id/entri/kenapa',
      ],
    },
  ],
  en: [
    {
      standard: 'going to',
      informal: 'gonna',
      sources: [
        'https://en.wiktionary.org/wiki/gonna',
        'https://dictionary.cambridge.org/dictionary/english/gonna',
      ],
    },
    {
      standard: 'want to',
      informal: 'wanna',
      sources: [
        'https://en.wiktionary.org/wiki/wanna',
        'https://dictionary.cambridge.org/dictionary/english/wanna',
      ],
    },
    {
      standard: 'yes',
      informal: 'yeah',
      sources: [
        'https://en.wiktionary.org/wiki/yeah',
        'https://dictionary.cambridge.org/dictionary/english/yeah',
      ],
    },
    {
      standard: 'hello',
      informal: 'hi',
      sources: [
        'https://en.wiktionary.org/wiki/hi',
        'https://dictionary.cambridge.org/dictionary/english/hi',
      ],
    },
  ],
};

const refusal = (
  { id }: LexiconEntry,
  field: string,
  why: string,
): LoadError => ({
  kind: 'lexicon',
  item: id,
  field,
  message: `lexicon ${id}: ${why}`,
});

/** Every text a word teaches: its own and its variants'. */
const formsOf = ({ target, variants = [] }: LexiconEntry): string[] => [
  target,
  ...variants.map((variant) => variant.target),
];

/** Lower case, with one space around every word. */
const spaced = (text: string): string =>
  ` ${text
    .toLowerCase()
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter((word) => word !== '')
    .join(' ')} `;

/** A word on the coarse-word list warns the player (AC3). */
export function coarseCautions(course: CoursePack): Judged {
  const { words, ordinary } = COARSE_WORDS[course.targetLang];
  const coarse = words.filter((word) => !ordinary.includes(word));
  const errors = course.lexicon
    .filter(({ caution }) => caution === undefined)
    .flatMap((item) => {
      const forms = formsOf(item).map(spaced);
      const found = coarse.find((word) =>
        forms.some((form) => form.includes(spaced(word))),
      );
      return found === undefined
        ? []
        : [
            refusal(
              item,
              'caution',
              `"${found}" is on the coarse-word list, so it needs a caution`,
            ),
          ];
    });
  return { judged: course.lexicon.flatMap(formsOf).length, errors };
}

/** The words picked up in the course's first region. */
function firstRegionWords(course: CoursePack): LexiconEntry[] {
  const [first] = course.regions;
  const ids = new Set(
    course.destinations
      .filter(({ region }) => region === first?.id)
      .flatMap(({ lexicon }) => lexicon),
  );
  return course.lexicon.filter(({ id }) => ids.has(id));
}

/** An everyday word in region 1 shows its informal form (AC4). */
export function everydayForms(course: CoursePack): Judged {
  const words = firstRegionWords(course);
  const errors = words.flatMap((item) =>
    EVERYDAY_PAIRS[course.targetLang]
      .filter(
        ({ standard, informal }) =>
          item.target.toLowerCase() === standard &&
          !(item.variants ?? []).some(
            ({ target, register }) =>
              target === informal && register === 'informal',
          ),
      )
      .map(({ informal }) =>
        refusal(
          item,
          'variants',
          `"${item.target}" needs its informal form "${informal}" as a variant`,
        ),
      ),
  );
  return { judged: words.length, errors };
}

/** No word in region 1 is slang with no other form (AC5). */
export function slangOnly(course: CoursePack): Judged {
  const words = firstRegionWords(course);
  const errors = words
    .filter(
      ({ register, variants = [] }) =>
        register === 'slang' &&
        !variants.some((variant) =>
          ['formal', 'neutral', 'informal'].includes(variant.register),
        ),
    )
    .map((item) =>
      refusal(
        item,
        'register',
        'is slang only, which starts in region 2; give it a formal, neutral or informal form',
      ),
    );
  return { judged: words.length, errors };
}
