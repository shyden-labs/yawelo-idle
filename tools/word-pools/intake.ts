/**
 * The intake's one run (#105): reads each pinned file, builds both pools and
 * the report, and writes all three only when every check has passed.
 */
import {
  bandSizes,
  buildPool,
  candidate,
  checkFloor,
  checkLicences,
  checkSha,
  frequencyRanks,
  lemmaOfLine,
  listedLevels,
  merge,
  poolJson,
  rankedLevels,
  REVIEWED_LICENCES,
  type Candidate,
  type Counts,
  type Entry,
  type Exclusion,
  type Level,
  type Levels,
  type PoolItem,
  type Source,
} from './pools.ts';

/** Everything the intake touches outside itself, so tests can stand it in. */
export interface IntakeIo {
  readonly has: (file: string) => boolean;
  readonly download: (url: string, file: string) => Promise<void>;
  readonly sha256: (file: string) => Promise<string>;
  readonly text: (file: string) => string;
  /** The lines of a gzipped file. */
  readonly lines: (file: string) => AsyncIterable<string>;
  readonly write: (name: string, text: string) => void;
  readonly out: (line: string) => void;
}

export type Language = 'id' | 'en';

export interface IntakeConfig {
  readonly sources: readonly Source[];
  readonly exclusions: Readonly<Record<Language, readonly Exclusion[]>>;
  readonly floors: Readonly<Record<Language, Pick<Counts, 'read' | 'kept'>>>;
}

/** How the extract names each language, in the order the pools are built. */
const LANGUAGES: readonly (readonly [Language, string])[] = [
  ['id', 'Indonesian'],
  ['en', 'English'],
];

interface Pool {
  readonly language: Language;
  readonly items: readonly PoolItem[];
  readonly counts: Counts;
}

/** The registry's source with this id. */
function sourceIn(sources: readonly Source[], id: string): Source {
  const source = sources.find((each) => each.id === id);
  if (source === undefined)
    throw new Error(`no source "${id}" in the registry`);
  return source;
}

/** Every lemma of an extract, and the entries of the frequent ones. */
async function readExtract(
  lines: AsyncIterable<string>,
  name: string,
  ranks: ReadonlyMap<string, number>,
): Promise<{ read: Set<string>; candidates: Candidate[] }> {
  const read = new Set<string>();
  const found: Candidate[] = [];
  for await (const line of lines) {
    const lemma = lemmaOfLine(line, name);
    read.add(lemma);
    if (!ranks.has(lemma)) continue;
    const usable = candidate(JSON.parse(line) as Entry);
    if (usable !== undefined) found.push(usable);
  }
  return { read, candidates: merge(found) };
}

/** The candidates' lemmas, most frequent first, each once. */
const byRank = (
  candidates: readonly Candidate[],
  ranks: ReadonlyMap<string, number>,
): string[] => {
  const usable = new Set(candidates.map(({ lemma }) => lemma));
  return [...ranks.keys()].filter((lemma) => usable.has(lemma));
};

const row = (cells: readonly (string | number)[]): string =>
  `| ${cells.join(' | ')} |`;

/** How many distinct lemmas of a pool have a word at this level. */
const atLevel = (items: readonly PoolItem[], level: Level): number =>
  new Set(items.filter(({ cefr }) => cefr === level).map(({ lemma }) => lemma))
    .size;

function report(
  sources: readonly Source[],
  bands: Record<Level, number>,
  pools: readonly Pool[],
): string {
  return `${[
    '# Candidate word pools',
    '',
    'Written by `npm run word-pools` (#105). Do not edit.',
    '',
    '## Sources',
    '',
    ...sources.map(
      ({ id, url, retrieved, sha256, licence }) =>
        `- **${id}**: ${url}, retrieved ${retrieved}, SHA-256 \`${sha256}\`, licence ${licence}`,
    ),
    '',
    ...Object.entries(REVIEWED_LICENCES).map(
      ([licence, terms]) => `${licence}: ${terms}`,
    ),
    '',
    '## How each word got its level',
    '',
    'English: the level the CEFR-J Wordlist 1.5 gives the word as that part of speech. A word it puts at B2, or does not list, is left out.',
    '',
    `Indonesian: no openly licensed CEFR list was found, so the level is an estimate from frequency. The most frequent usable words fill bands the size of CEFR-J's: ${Object.entries(
      bands,
    )
      .map(([level, size]) => `${level} ${String(size)}`)
      .join(', ')}.`,
    '',
    '## Counts, in lemmas',
    '',
    row([
      'Language',
      'Read',
      'Not in the frequency list',
      'No usable sense',
      'Above B1',
      'Excluded',
      'Kept',
      'A1',
      'A2',
      'B1',
    ]),
    row(Array.from({ length: 10 }, () => '---')),
    ...pools.map(({ language, items, counts }) =>
      row([
        language,
        counts.read,
        counts.infrequent,
        counts.unusable,
        counts.aboveB1,
        counts.excluded,
        counts.kept,
        atLevel(items, 'A1'),
        atLevel(items, 'A2'),
        atLevel(items, 'B1'),
      ]),
    ),
    '',
    'A lemma with two parts of speech can count at two levels.',
  ].join('\n')}\n`;
}

/** Runs the whole intake; a refusal leaves the written pools as they were. */
export async function intake(
  { sources, exclusions, floors }: IntakeConfig,
  io: IntakeIo,
): Promise<void> {
  checkLicences(sources);
  for (const source of sources) {
    if (!io.has(source.file)) {
      io.out(`downloading ${source.url}`);
      await io.download(source.url, source.file);
    }
    checkSha(source, await io.sha256(source.file));
  }
  const list = io.text(sourceIn(sources, 'cefr-j').file);
  const bands = bandSizes(list);
  const pools: Pool[] = [];
  for (const [language, name] of LANGUAGES) {
    const extract = sourceIn(sources, `wiktionary-${language}`);
    const ranks = frequencyRanks(
      io.text(sourceIn(sources, `frequency-${language}`).file),
    );
    const { read, candidates } = await readExtract(
      io.lines(extract.file),
      name,
      ranks,
    );
    const levels: Levels =
      language === 'en'
        ? listedLevels(list)
        : rankedLevels(byRank(candidates, ranks), bands);
    const { items, counts } = buildPool({
      read,
      candidates,
      ranks,
      levels,
      exclusions: exclusions[language],
      licence: extract.licence,
    });
    io.out(`${language}: ${JSON.stringify(counts)}`);
    checkFloor(language, counts, floors[language]);
    pools.push({ language, items, counts });
  }
  for (const { language, items } of pools)
    io.write(`${language}.json`, poolJson(items));
  io.write('report.md', report(sources, bands, pools));
}
