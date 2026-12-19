/**
 * Candidate word pools from open data (#105; spec §5.3, D17). Everything here
 * is a plain function over text already read; `main.ts` does the reading.
 *
 * A pool is where drafting starts, never what ships: each word still needs
 * its own evidence (D18) before it enters a course.
 */
import { LICENCES } from '@yawelo-idle/content';

/** One downloaded file, pinned: the registry in `sources.json`. */
export interface Source {
  readonly id: string;
  readonly file: string;
  readonly url: string;
  /** The day it was downloaded, ISO-8601. */
  readonly retrieved: string;
  readonly sha256: string;
  readonly licence: string;
}

export type Level = 'A1' | 'A2' | 'B1';

/** A word the pool leaves out, and why (#105 AC5). */
export interface Exclusion {
  readonly lemma: string;
  readonly why: string;
}

export interface PoolItem {
  readonly lemma: string;
  readonly pos: string;
  readonly rank: number;
  readonly cefr: Level;
  readonly glosses: readonly string[];
  /** Indonesian for an English word; an Indonesian word's glosses are English. */
  readonly translations?: readonly string[];
  /** True when a vulgar or offensive sense was left out: draft with care. */
  readonly sensitive?: true;
  readonly source: string;
  readonly licence: string;
}

/** The part of a Wiktionary extract's entry a pool reads. */
export interface Entry {
  readonly word: string;
  readonly pos: string;
  readonly senses?: readonly Sense[];
  readonly translations?: readonly Translation[];
}

interface Sense {
  readonly glosses?: readonly string[];
  readonly tags?: readonly string[];
  readonly translations?: readonly Translation[];
}

interface Translation {
  readonly lang_code?: string;
  readonly word?: string;
  readonly tags?: readonly string[];
}

/** One word as one part of speech, with the senses a learner can use. */
export interface Candidate {
  readonly lemma: string;
  readonly pos: string;
  readonly glosses: readonly string[];
  readonly translations: readonly string[];
  readonly sensitive: boolean;
}

/** Gives a candidate its level, or undefined when it is above B1. */
export type Levels = (lemma: string, pos: string) => Level | undefined;

/** How many lemmas were kept, and refused for each reason (#105 AC6). */
export interface Counts {
  readonly read: number;
  readonly infrequent: number;
  readonly unusable: number;
  readonly aboveB1: number;
  readonly excluded: number;
  readonly kept: number;
}

/**
 * Licences a pool may read beyond the two the game ships, each reviewed by
 * reading its terms. Nothing under one is copied into a pool.
 */
export const REVIEWED_LICENCES: Readonly<Record<string, string>> = {
  'LicenseRef-CEFR-J':
    'Free for research and commercial use when cited (terms read 2026-12-19). It only decides which English words are A1 to B1.',
};

/** Refuses the whole run when any source's licence is not one we may use. */
export function checkLicences(sources: readonly Source[]): void {
  const allowed: readonly string[] = [
    ...LICENCES,
    ...Object.keys(REVIEWED_LICENCES),
  ];
  for (const { id, licence } of sources)
    if (!allowed.includes(licence))
      throw new Error(
        `${id}: licence "${licence}" is not one of ${allowed.join(', ')}`,
      );
}

/** Refuses a file that is not the one its source records. */
export function checkSha({ id, file, sha256 }: Source, actual: string): void {
  if (actual !== sha256)
    throw new Error(`${id}: ${file} is ${actual}, not the recorded ${sha256}`);
}

/** Each word's place in a `word count` list, most frequent first. */
export function frequencyRanks(text: string): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const [index, line] of text.trimEnd().split('\n').entries()) {
    const [word = ''] = line.split(' ');
    if (!ranks.has(word)) ranks.set(word, index + 1);
  }
  return ranks;
}

/** The word a line of the extract is about, read without parsing the line. */
export function lemmaOfLine(line: string, language: string): string {
  const [, word] =
    new RegExp(
      String.raw`"word": ("(?:[^"\\]|\\.)*"), "lang": "${language}"`,
    ).exec(line) ?? [];
  if (word === undefined)
    throw new Error(`no ${language} word in: ${line.slice(0, 80)}`);
  return JSON.parse(word) as string;
}

/** The parts of speech a lesson teaches, as Wiktionary's extract names them. */
const TAUGHT: ReadonlySet<string> = new Set([
  'noun',
  'verb',
  'adj',
  'adv',
  'pron',
  'prep',
  'conj',
  'det',
  'article',
  'num',
  'intj',
  'particle',
  'classifier',
]);

/** Senses a beginner has no use for. */
const UNUSABLE: ReadonlySet<string> = new Set([
  'form-of',
  'alt-of',
  'abbreviation',
  'initialism',
  'acronym',
  'misspelling',
  'obsolete',
  'archaic',
  'dated',
  'historical',
  'rare',
  'uncommon',
  'dialectal',
  'slang',
  'nonstandard',
  'proscribed',
  'morpheme',
  'no-gloss',
  'empty-gloss',
]);

/** Senses that never reach a learner; losing one marks the word sensitive. */
const OFFENSIVE: ReadonlySet<string> = new Set([
  'vulgar',
  'offensive',
  'derogatory',
  'slur',
]);

/** One lower-case word, hyphens and apostrophes allowed inside it. */
const WORD = /^[a-z]+(?:['-][a-z]+)*$/;

const hasTag = (
  tags: readonly string[] | undefined,
  among: ReadonlySet<string>,
): boolean => (tags ?? []).some((tag) => among.has(tag));

const unique = (words: readonly string[]): string[] => [...new Set(words)];

/** The usable part of one entry, or undefined when none of it is. */
export function candidate(entry: Entry): Candidate | undefined {
  const { word, pos, senses = [], translations = [] } = entry;
  if (!WORD.test(word) || !TAUGHT.has(pos)) return undefined;
  if (word.length === 1 && word !== 'a' && word !== 'i') return undefined;
  const clean = senses.filter(({ tags }) => !hasTag(tags, OFFENSIVE));
  const usable = clean.filter(({ tags }) => !hasTag(tags, UNUSABLE));
  const glosses = unique(
    usable.flatMap((sense) => sense.glosses?.at(-1) ?? []),
  );
  if (glosses.length === 0) return undefined;
  const indonesian = [
    // The entry's own come first: Wiktionary puts the commonest sense's there.
    ...translations,
    ...usable.flatMap((sense) => sense.translations ?? []),
  ].filter(
    ({ lang_code, tags }) =>
      lang_code === 'id' && !hasTag(tags, UNUSABLE) && !hasTag(tags, OFFENSIVE),
  );
  return {
    lemma: word,
    pos,
    glosses,
    translations: unique(indonesian.flatMap((each) => each.word ?? [])),
    sensitive: clean.length < senses.length,
  };
}

/** Enough meanings to draft from; the rest are the rarer ones. */
const MOST_GLOSSES = 5;

/** Joins a word's entries (one per etymology) within each part of speech. */
export function merge(candidates: readonly Candidate[]): Candidate[] {
  const joined = new Map<string, Candidate>();
  for (const each of candidates) {
    const key = `${each.lemma}\t${each.pos}`;
    const before = joined.get(key);
    joined.set(key, {
      lemma: each.lemma,
      pos: each.pos,
      glosses: unique([...(before?.glosses ?? []), ...each.glosses]).slice(
        0,
        MOST_GLOSSES,
      ),
      translations: unique([
        ...(before?.translations ?? []),
        ...each.translations,
      ]),
      sensitive: (before?.sensitive ?? false) || each.sensitive,
    });
  }
  return [...joined.values()];
}

/** CEFR-J's parts of speech, in the extract's names. */
const CEFRJ_POS: Readonly<Record<string, string>> = {
  noun: 'noun',
  verb: 'verb',
  'be-verb': 'verb',
  'do-verb': 'verb',
  'have-verb': 'verb',
  'modal auxiliary': 'verb',
  adjective: 'adj',
  adverb: 'adv',
  pronoun: 'pron',
  preposition: 'prep',
  conjunction: 'conj',
  determiner: 'det',
  number: 'num',
  interjection: 'intj',
  'infinitive-to': 'particle',
};

const LEVELS: readonly Level[] = ['A1', 'A2', 'B1'];

interface ListedRow {
  readonly headword: string;
  readonly pos: string;
  readonly level: Level;
}

/** The list's A1 to B1 rows. */
function listed(csv: string): ListedRow[] {
  const [, ...lines] = csv.trimEnd().split(/\r?\n/);
  return lines.flatMap((line) => {
    const [headword = '', label = '', cefr] = line.split(',');
    const pos = CEFRJ_POS[label];
    if (pos === undefined)
      throw new Error(`"${label}" is no part of speech we map: ${line}`);
    const level = LEVELS.find((each) => each === cefr);
    return level === undefined ? [] : [{ headword, pos, level }];
  });
}

/** The lowest level recorded under each key. */
function lowest(
  rows: readonly (readonly [string, Level])[],
): Map<string, Level> {
  const levels = new Map<string, Level>();
  for (const [key, level] of rows) {
    const before = levels.get(key);
    if (before === undefined || level < before) levels.set(key, level);
  }
  return levels;
}

/** English: the level CEFR-J gives any spelling of a word as that part of speech. */
export function listedLevels(csv: string): Levels {
  const levels = lowest(
    listed(csv).flatMap(({ headword, pos, level }) =>
      headword.split('/').map((lemma) => [`${lemma}\t${pos}`, level] as const),
    ),
  );
  return (lemma, pos) => levels.get(`${lemma}\t${pos}`);
}

/** How many distinct headwords CEFR-J first lists at each level. */
export function bandSizes(csv: string): Record<Level, number> {
  const sizes = { A1: 0, A2: 0, B1: 0 };
  for (const level of lowest(
    listed(csv).map(({ headword, level }) => [headword, level] as const),
  ).values())
    sizes[level] += 1;
  return sizes;
}

/**
 * Indonesian: no openly licensed CEFR list exists, so the most frequent
 * usable words fill bands the size of CEFR-J's. `lemmas` is in rank order.
 */
export function rankedLevels(
  lemmas: readonly string[],
  sizes: Record<Level, number>,
): Levels {
  const bands = LEVELS.flatMap((level) =>
    Array.from({ length: sizes[level] }, () => level),
  );
  const levels = new Map(lemmas.map((lemma, place) => [lemma, bands[place]]));
  return (lemma) => levels.get(lemma);
}

/** The pool and an account of every lemma read; each is counted once. */
export function buildPool({
  read,
  candidates,
  ranks,
  levels,
  exclusions,
  licence,
}: {
  readonly read: ReadonlySet<string>;
  readonly candidates: readonly Candidate[];
  readonly ranks: ReadonlyMap<string, number>;
  readonly levels: Levels;
  readonly exclusions: readonly Exclusion[];
  readonly licence: string;
}): { readonly items: PoolItem[]; readonly counts: Counts } {
  const ranked = candidates.flatMap((each) => {
    const rank = ranks.get(each.lemma);
    return rank === undefined ? [] : [{ ...each, rank }];
  });
  const levelled = ranked.flatMap((each) => {
    const cefr = levels(each.lemma, each.pos);
    return cefr === undefined ? [] : [{ ...each, cefr }];
  });
  const lemmas = (of: readonly { readonly lemma: string }[]): Set<string> =>
    new Set(of.map(({ lemma }) => lemma));
  const inLevel = lemmas(levelled);
  const left = lemmas(exclusions);
  for (const lemma of left)
    if (!inLevel.has(lemma))
      throw new Error(`the exclusion "${lemma}" matches no word in the pool`);
  const items = levelled
    .filter(({ lemma }) => !left.has(lemma))
    .sort((a, b) => a.rank - b.rank || (a.pos < b.pos ? -1 : 1))
    .map(({ lemma, pos, rank, cefr, glosses, translations, sensitive }) => ({
      lemma,
      pos,
      rank,
      cefr,
      glosses,
      ...(translations.length === 0 ? {} : { translations }),
      ...(sensitive ? { sensitive } : {}),
      source: `wiktionary:${lemma}`,
      licence,
    }));
  const frequent = [...read].filter((lemma) => ranks.has(lemma)).length;
  const usable = lemmas(ranked).size;
  return {
    items,
    counts: {
      read: read.size,
      infrequent: read.size - frequent,
      unusable: frequent - usable,
      aboveB1: usable - inLevel.size,
      excluded: left.size,
      kept: inLevel.size - left.size,
    },
  };
}

/** Refuses a run that read or kept less than the measured run did. */
export function checkFloor(
  language: string,
  counts: Counts,
  floor: Pick<Counts, 'read' | 'kept'>,
): void {
  for (const what of ['read', 'kept'] as const)
    if (counts[what] < floor[what])
      throw new Error(
        `${language}: ${what} ${String(counts[what])} lemmas, fewer than ${String(floor[what])}`,
      );
}

/** One word per line, so a changed pool is a readable diff. */
export const poolJson = (items: readonly PoolItem[]): string =>
  `[\n${items.map((item) => JSON.stringify(item)).join(',\n')}\n]\n`;
