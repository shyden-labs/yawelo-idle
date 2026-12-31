import { describe, expect, it } from 'vitest';
import {
  intake,
  type IntakeConfig,
  type IntakeIo,
} from '../../tools/word-pools/intake.ts';

/** One intake run (#105) with its files, downloads and output stood in. */

const line = (word: string, lang: string, senses: object[]): string =>
  JSON.stringify({ pos: 'noun', word: '@', senses }).replace(
    '"word":"@"',
    `"word": "${word}", "lang": "${lang}"`,
  );

const FILES: Readonly<Record<string, string>> = {
  'id.jsonl.gz': [
    line('rumah', 'Indonesian', [{ glosses: ['house'] }]),
    line('bajingan', 'Indonesian', [{ glosses: ['crook'] }]),
    line('langka', 'Indonesian', [{ glosses: ['scarce'] }]),
  ].join('\n'),
  'en.jsonl.gz': line('house', 'English', [
    {
      glosses: ['a building'],
      translations: [{ lang_code: 'id', word: 'rumah' }],
    },
  ]),
  'id.txt': 'rumah 9\nbajingan 5\n',
  'en.txt': 'house 9\n',
  'cefrj.csv': 'headword,pos,CEFR\nhouse,noun,A1\nnice,adjective,A2\n',
};

const source = (id: string, file: string, licence = 'CC-BY-SA-4.0') => ({
  id,
  file,
  url: `https://example.test/${file}`,
  retrieved: '2026-12-19',
  sha256: `sha of ${file}`,
  licence,
});

const CONFIG: IntakeConfig = {
  sources: [
    source('wiktionary-id', 'id.jsonl.gz'),
    source('wiktionary-en', 'en.jsonl.gz'),
    source('frequency-id', 'id.txt'),
    source('frequency-en', 'en.txt'),
    source('cefr-j', 'cefrj.csv', 'LicenseRef-CEFR-J'),
  ],
  exclusions: { id: [{ lemma: 'bajingan', why: 'an insult' }], en: [] },
  floors: { id: { read: 3, kept: 1 }, en: { read: 1, kept: 1 } },
};

async function run(
  config: IntakeConfig = CONFIG,
  present: readonly string[] = Object.keys(FILES),
  shas: Readonly<Record<string, string>> = {},
) {
  const written = new Map<string, string>();
  const downloads: string[] = [];
  const out: string[] = [];
  const read = (file: string): string => FILES[file] ?? '';
  const io: IntakeIo = {
    has: (file) => present.includes(file),
    download: (url, file) => {
      downloads.push(`${url} ${file}`);
      return Promise.resolve();
    },
    sha256: (file) => Promise.resolve(shas[file] ?? `sha of ${file}`),
    text: read,
    lines: async function* (file) {
      yield* await Promise.resolve(read(file).split('\n'));
    },
    write: (name, text) => {
      written.set(name, text);
    },
    out: (text) => {
      out.push(text);
    },
  };
  const error = await intake(config, io).then(
    () => undefined,
    (each: unknown) => (each as Error).message,
  );
  return { written, downloads, out, error };
}

const pool = (written: ReadonlyMap<string, string>, name: string): unknown =>
  JSON.parse(written.get(name) ?? 'null');

describe('an intake run', () => {
  it('writes the Indonesian pool', async () => {
    const { written, error } = await run();
    expect(error).toBeUndefined();
    expect(pool(written, 'id.json')).toEqual([
      {
        lemma: 'rumah',
        pos: 'noun',
        rank: 1,
        cefr: 'A1',
        glosses: ['house'],
        source: 'wiktionary:rumah',
        licence: 'CC-BY-SA-4.0',
      },
    ]);
  });

  it('writes the English pool with its Indonesian translations', async () => {
    const { written } = await run();
    expect(pool(written, 'en.json')).toEqual([
      {
        lemma: 'house',
        pos: 'noun',
        rank: 1,
        cefr: 'A1',
        glosses: ['a building'],
        translations: ['rumah'],
        source: 'wiktionary:house',
        licence: 'CC-BY-SA-4.0',
      },
    ]);
  });

  it.each([
    'https://example.test/cefrj.csv',
    'sha of id.jsonl.gz',
    'LicenseRef-CEFR-J',
    '| id | 3 | 1 | 0 | 0 | 1 | 1 | 1 | 0 | 0 |',
    '| en | 1 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |',
    'A1 1, A2 1, B1 0',
  ])('reports "%s"', async (text) => {
    const { written } = await run();
    expect(written.get('report.md')).toContain(text);
  });

  it('writes the same bytes when run again', async () => {
    const [first, second] = [await run(), await run()];
    expect(first.error).toBeUndefined();
    expect([...second.written]).toEqual([...first.written]);
  });

  it('downloads only the files it does not have', async () => {
    const { downloads } = await run(CONFIG, [
      'id.txt',
      'en.txt',
      'cefrj.csv',
      'id.jsonl.gz',
    ]);
    expect(downloads).toEqual(['https://example.test/en.jsonl.gz en.jsonl.gz']);
  });

  it('refuses an unlicensed source before downloading anything', async () => {
    const { error, downloads, written } = await run(
      {
        ...CONFIG,
        sources: [...CONFIG.sources, source('odd', 'odd.txt', 'unknown')],
      },
      [],
    );
    expect(error).toContain('odd: licence "unknown"');
    expect(downloads).toEqual([]);
    expect(written.size).toBe(0);
  });

  it('writes nothing when a file is not the recorded one', async () => {
    const { error, written } = await run(CONFIG, Object.keys(FILES), {
      'en.txt': 'other',
    });
    expect(error).toContain('frequency-en: en.txt is other');
    expect(written.size).toBe(0);
  });

  it('writes nothing when a pool falls below its floor', async () => {
    const { error, written } = await run({
      ...CONFIG,
      floors: { ...CONFIG.floors, en: { read: 1, kept: 2 } },
    });
    expect(error).toContain('en: kept 1 lemmas, fewer than 2');
    expect(written.size).toBe(0);
  });

  it('refuses a registry that lacks a source it reads', async () => {
    const { error } = await run({
      ...CONFIG,
      sources: CONFIG.sources.filter(({ id }) => id !== 'cefr-j'),
    });
    expect(error).toBe('no source "cefr-j" in the registry');
  });
});
