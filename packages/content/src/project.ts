/**
 * A loaded course pack as the nested `CourseData` core plays (#462). The pack
 * is flat and joins its items by id; core wants each region holding its own.
 */
import {
  byCodeUnit,
  type CardScope,
  type CardSet,
  type CourseData,
  type LexiconItem,
} from '@yawelo-idle/core';
import type { CoursePack, LexiconEntry, LoadError } from './index.ts';

/** Why a pack would not project: every unresolved id, naming item and field. */
export class ProjectionError extends Error {
  readonly errors: readonly LoadError[];

  constructor(errors: readonly LoadError[]) {
    super(errors.map(({ message }) => message).join('\n'));
    this.name = 'ProjectionError';
    this.errors = errors;
  }
}

/** The part of a word core reads. */
const wordOf = ({ id, tags, cefr, root }: LexiconEntry): LexiconItem => ({
  id,
  tags,
  cefr,
  ...(root === undefined ? {} : { root }),
});

/** Looks ids up for one projection, collecting each one that is not there. */
function resolver(course: CoursePack) {
  const errors: LoadError[] = [];
  const refuse = (kind: string, item: string, field: string, why: string) => {
    errors.push({ kind, item, field, message: `${kind} ${item}: ${why}` });
  };
  const words = new Map(course.lexicon.map((each) => [each.id, wordOf(each)]));
  const regions = new Set(course.regions.map(({ id }) => id));
  const roots = new Set(course.lexicon.map(({ root }) => root));
  const taught = new Set<string>();
  let judged = 0;

  return {
    errors,
    judged: () => judged,
    /** Each item's region is one of the course's. */
    placed(
      kind: string,
      items: readonly { readonly id: string; readonly region: string }[],
    ): void {
      judged += items.length;
      for (const { id, region } of items)
        if (!regions.has(region))
          refuse(kind, id, 'region', `region names no region: ${region}`);
    },
    /** The words a field lists, in the order it lists them. */
    words(
      kind: string,
      item: string,
      field: string,
      ids: readonly string[],
    ): LexiconItem[] {
      judged += ids.length;
      return ids.flatMap((id) => {
        const word = words.get(id);
        if (word === undefined) {
          refuse(kind, item, field, `${field} names no word: ${id}`);
          return [];
        }
        taught.add(id);
        return [word];
      });
    },
    /** Each root a grammar node multiplies is the root of some word. */
    roots(item: string, ids: readonly string[]): void {
      judged += ids.length;
      for (const id of ids)
        if (!roots.has(id))
          refuse(
            'grammarNodes',
            item,
            'roots',
            `roots names the root of no word: ${id}`,
          );
    },
    /** A card's set is in the card's own region, where core looks it up. */
    set(item: string, region: string, sets: readonly CardSet[], id: string) {
      judged += 1;
      if (!sets.some((set) => set.id === id))
        refuse(
          'cultureCards',
          item,
          'setId',
          `setId names no card set in ${region}: ${id}`,
        );
    },
    /** A town card's town is a destination of the card's own region (#1375 AC1). */
    town(
      item: string,
      region: string,
      destinations: readonly { readonly id: string }[],
      scope: CardScope,
    ) {
      if (scope.kind !== 'town') return;
      judged += 1;
      if (!destinations.some(({ id }) => id === scope.town))
        refuse(
          'cultureCards',
          item,
          'scope.town',
          `scope.town names no destination in ${region}: ${scope.town}`,
        );
    },
    /** A region draws its own motifs, and every motif is drawn (#110 AC4). */
    motifs(): void {
      judged += course.motifs.length;
      const drawn = new Set<CoursePack['motifs'][number]>();
      for (const { id: region, motifs } of course.regions) {
        judged += motifs.length;
        for (const id of motifs) {
          const motif = course.motifs.find(
            (each) => each.id === id && each.region === region,
          );
          if (motif === undefined)
            refuse(
              'regions',
              region,
              'motifs',
              `motifs names no motif in ${region}: ${id}`,
            );
          else drawn.add(motif);
        }
      }
      for (const motif of course.motifs)
        if (!drawn.has(motif))
          refuse('motifs', motif.id, 'id', 'its region does not use it');
    },
    /**
     * A word nothing teaches would vanish from the course. An id refused above
     * can leave a word untaught, so this waits until everything else resolves.
     */
    everyWordTaught(): void {
      judged += course.lexicon.length;
      if (errors.length > 0) return;
      for (const { id } of course.lexicon)
        if (!taught.has(id))
          refuse(
            'lexicon',
            id,
            'id',
            'no destination, culture card or grammar node teaches it',
          );
    },
  };
}

/** A pack resolved: the course, how many ids were judged, and each refusal. */
interface Resolved {
  readonly data: CourseData;
  readonly judged: number;
  readonly errors: readonly LoadError[];
}

/**
 * The pack's regions with their items inside, and every id that resolves to
 * nothing. `data` is whole only when `errors` is empty. Regions, and the
 * items in each, keep the pack's order; a destination's words keep the order
 * it lists them in, which is the order they are picked up.
 */
export function resolveReferences(course: CoursePack): Resolved {
  const find = resolver(course);
  find.placed('destinations', course.destinations);
  find.placed('encounters', course.encounters);
  find.placed('cardSets', course.cardSets);
  find.placed('cultureCards', course.cultureCards);
  find.placed('grammarNodes', course.grammarNodes);
  find.placed('motifs', course.motifs);
  find.motifs();

  const regions = course.regions.map(({ id: regionId, country }) => {
    const here = <T extends { readonly region: string }>(items: readonly T[]) =>
      items.filter(({ region }) => region === regionId);
    const cardSets = here(course.cardSets).map(({ id, bonus }) => ({
      id,
      bonus,
    }));
    const destinations = here(course.destinations);
    return {
      id: regionId,
      country,
      destinations: destinations.map(({ id, lexicon }) => ({
        id,
        lexicon: find.words('destinations', id, 'lexicon', lexicon),
      })),
      encounters: here(course.encounters).map(({ id, tags, tier }) => ({
        id,
        tags,
        tier,
      })),
      cardSets,
      cultureCards: here(course.cultureCards).map(
        ({ id, scope, setId, tags, bonus, phrasePack, festival }) => {
          find.set(id, regionId, cardSets, setId);
          find.town(id, regionId, destinations, scope);
          return {
            id,
            scope,
            setId,
            tags,
            bonus,
            phrasePack: find.words(
              'cultureCards',
              id,
              'phrasePack',
              phrasePack,
            ),
            ...(festival === undefined ? {} : { festival }),
          };
        },
      ),
      grammarNodes: here(course.grammarNodes).map(({ id, roots, derived }) => {
        find.roots(id, roots);
        return {
          id,
          roots,
          derived: find.words('grammarNodes', id, 'derived', derived),
        };
      }),
    };
  });

  find.everyWordTaught();

  const tags = new Set(
    [...course.lexicon, ...course.encounters, ...course.cultureCards].flatMap(
      (item) => item.tags,
    ),
  );
  return {
    data: { id: course.id, tags: [...tags].sort(byCodeUnit), regions },
    judged: find.judged(),
    errors: find.errors,
  };
}

/**
 * The course core plays. An id that resolves to nothing is never skipped:
 * every one is named in the `ProjectionError` thrown.
 */
export function projectCourse(course: CoursePack): CourseData {
  const { data, errors } = resolveReferences(course);
  if (errors.length > 0) throw new ProjectionError(errors);
  return data;
}
