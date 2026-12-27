import { describe, expect, it } from 'vitest';
import {
  auditAudio,
  judgeLevel,
  LOUDNESS,
  type AudioEntry,
} from '../src/audio';

/**
 * The audio intake (#288): every file in `packages/content/audio/` has a
 * manifest entry with its source and licence, and every entry its files
 * (AC1, AC2); each is shipped as Opus-in-WebM or Ogg Vorbis plus an AAC
 * fallback (AC3); music is judged by its loudness and a sound effect by its
 * true peak (AC4; Shyden, 2026-12-27: "(a) Peak limit only, -1 dBTP").
 */

const entry = (over: Record<string, unknown> = {}): AudioEntry => ({
  id: 'harbour-theme',
  kind: 'music',
  files: ['music/harbour-theme.webm', 'music/harbour-theme.m4a'],
  source: 'https://example.org/packs/harbour',
  author: 'A. Composer',
  licence: 'CC0-1.0',
  duration: 92.5,
  loudness: -18.2,
  ...over,
});

const FILES = ['music/harbour-theme.webm', 'music/harbour-theme.m4a'];

describe('auditAudio (AC1, AC2, AC3)', () => {
  it('passes an entry with its files, source and licence', () => {
    expect(auditAudio([entry()], FILES)).toEqual([]);
  });

  it('passes an empty manifest with no files', () => {
    expect(auditAudio([], [])).toEqual([]);
  });

  it('passes a CC-BY entry with its attribution text', () => {
    expect(
      auditAudio(
        [
          entry({
            licence: 'CC-BY-4.0',
            attribution: '"Harbour" by A. Composer, CC BY 4.0',
          }),
        ],
        FILES,
      ),
    ).toEqual([]);
  });

  it.each([
    [
      'a file with no entry',
      [],
      FILES,
      [
        'music/harbour-theme.webm: no manifest entry',
        'music/harbour-theme.m4a: no manifest entry',
      ],
    ],
    [
      'an entry whose file is missing',
      [entry()],
      ['music/harbour-theme.webm'],
      ['music/harbour-theme.m4a: in the manifest, not on disk'],
    ],
    [
      'a licence outside the two allowed',
      [entry({ licence: 'CC-BY-SA-4.0' })],
      FILES,
      ['harbour-theme: licence must be CC0-1.0 or CC-BY-4.0'],
    ],
    [
      'a CC-BY entry with no attribution',
      [entry({ licence: 'CC-BY-4.0' })],
      FILES,
      ['harbour-theme: CC-BY-4.0 needs its attribution text'],
    ],
    [
      'a CC-BY entry with a blank attribution',
      [entry({ licence: 'CC-BY-4.0', attribution: '  ' })],
      FILES,
      ['harbour-theme: CC-BY-4.0 needs its attribution text'],
    ],
    [
      'no AAC fallback',
      [entry({ files: ['music/harbour-theme.webm'] })],
      ['music/harbour-theme.webm'],
      [
        'harbour-theme: needs an Opus-in-WebM or Ogg Vorbis file first, then an .m4a fallback',
      ],
    ],
    [
      'the fallback first',
      [
        entry({
          files: ['music/harbour-theme.m4a', 'music/harbour-theme.webm'],
        }),
      ],
      FILES,
      [
        'harbour-theme: needs an Opus-in-WebM or Ogg Vorbis file first, then an .m4a fallback',
      ],
    ],
    [
      'a second file that is not AAC',
      [
        entry({
          files: ['music/harbour-theme.webm', 'music/harbour-theme.ogg'],
        }),
      ],
      ['music/harbour-theme.webm', 'music/harbour-theme.ogg'],
      [
        'harbour-theme: needs an Opus-in-WebM or Ogg Vorbis file first, then an .m4a fallback',
      ],
    ],
    [
      'a third file',
      [entry({ files: [...FILES, 'music/harbour-theme.ogg'] })],
      [...FILES, 'music/harbour-theme.ogg'],
      [
        'harbour-theme: needs an Opus-in-WebM or Ogg Vorbis file first, then an .m4a fallback',
      ],
    ],
    [
      'a source that is not a web address',
      [entry({ source: 'a friend' })],
      FILES,
      ['harbour-theme: source must be the pack’s web address'],
    ],
    [
      'two entries with one id',
      [entry(), entry({ files: ['music/b.ogg', 'music/b.m4a'] })],
      [...FILES, 'music/b.ogg', 'music/b.m4a'],
      ['harbour-theme: id used twice'],
    ],
    [
      'two entries naming one file',
      [entry(), entry({ id: 'other' })],
      FILES,
      [
        'music/harbour-theme.webm: named by two entries',
        'music/harbour-theme.m4a: named by two entries',
      ],
    ],
  ] as const)('names %s', (_case, manifest, files, problems) => {
    expect(auditAudio(manifest, files as readonly string[])).toEqual(problems);
  });

  it('names an entry that does not match the schema, by its position', () => {
    expect(auditAudio([{ id: 'x' }], [])).toEqual([
      'entry 1: not a valid audio entry (kind, files, source, author, licence, duration, loudness)',
    ]);
  });
});

/** A sound effect's entry: its true peak recorded, no loudness (a short effect reads -Infinity). */
const bell = (truePeak: number): AudioEntry =>
  ({
    id: 'bell',
    kind: 'sfx',
    files: ['sfx/bell.webm', 'sfx/bell.m4a'],
    source: 'https://example.org/packs/bells',
    author: 'A. Ringer',
    licence: 'CC0-1.0',
    duration: 0.3,
    truePeak,
  }) as unknown as AudioEntry;

/** `value` without its `key` field. */
const without = (value: object, key: string): unknown =>
  Object.fromEntries(Object.entries(value).filter(([k]) => k !== key));

/** What a browser measures: a file's loudness and its true peak. */
const level = (loudness: number, truePeak: number) => ({ loudness, truePeak });

describe('judgeLevel (AC4)', () => {
  it('states the music target, Sony ASWG-R001’s portable figure', () => {
    expect(LOUDNESS.music).toEqual({ target: -18, tolerance: 1 });
  });

  it('states the sound-effect limit: a true peak of -1 dBTP at most', () => {
    expect(LOUDNESS.sfx).toEqual({ maxTruePeak: -1 });
  });

  it.each([
    [-18, []],
    [-17.0, []],
    [-19.0, []],
    [-16.9, ['harbour-theme: -16.9 LKFS, outside -18 ± 1']],
    [-12, ['harbour-theme: -12.0 LKFS, outside -18 ± 1']],
    [-19.1, ['harbour-theme: -19.1 LKFS, outside -18 ± 1']],
  ] as const)('judges music measured at %d LKFS', (measured, problems) => {
    expect(
      judgeLevel(entry({ loudness: measured }), level(measured, -3)),
    ).toEqual(problems);
  });

  it('names a recorded loudness more than 0.5 LU from the measured one', () => {
    expect(judgeLevel(entry({ loudness: -18.2 }), level(-17.5, -3))).toEqual([
      'harbour-theme: the manifest says -18.2 LKFS, measured -17.5',
    ]);
  });

  it.each([
    [-1, []],
    [-6, []],
    [-0.9, ['bell: -0.9 dBTP, above the -1 dBTP limit']],
    [0.5, ['bell: 0.5 dBTP, above the -1 dBTP limit']],
  ] as const)(
    'judges a sound effect by its true peak, measured at %d dBTP',
    (peak, problems) => {
      expect(judgeLevel(bell(peak), level(-Infinity, peak))).toEqual(problems);
    },
  );

  it('never judges a sound effect by its loudness', () => {
    expect(judgeLevel(bell(-3), level(-4, -3))).toEqual([]);
  });

  it('names a recorded true peak more than 0.5 dB from the measured one', () => {
    expect(judgeLevel(bell(-3), level(-Infinity, -2.4))).toEqual([
      'bell: the manifest says -3.0 dBTP, measured -2.4',
    ]);
  });
});

describe('the manifest entry by kind (AC1, AC4)', () => {
  const SFX_FILES = ['sfx/bell.webm', 'sfx/bell.m4a'];
  const INVALID =
    'entry 1: not a valid audio entry (kind, files, source, author, licence, duration, loudness for music, truePeak for a sound effect)';

  it('passes a sound effect with its true peak and no loudness', () => {
    expect(auditAudio([bell(-3)], SFX_FILES)).toEqual([]);
  });

  it('refuses a sound effect with no true peak', () => {
    expect(auditAudio([without(bell(-3), 'truePeak')], SFX_FILES)).toContain(
      INVALID,
    );
  });

  it('refuses music with no loudness', () => {
    expect(auditAudio([without(entry(), 'loudness')], FILES)).toContain(
      INVALID,
    );
  });
});
