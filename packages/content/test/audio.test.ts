import { describe, expect, it } from 'vitest';
import {
  auditAudio,
  judgeLoudness,
  LOUDNESS,
  type AudioEntry,
} from '../src/audio';

/**
 * The audio intake (#288): every file in `packages/content/audio/` has a
 * manifest entry with its source and licence, and every entry its files
 * (AC1, AC2); each is shipped as Opus-in-WebM or Ogg Vorbis plus an AAC
 * fallback (AC3); loudness is judged against the stated targets (AC4).
 */

const entry = (over: Record<string, unknown> = {}): AudioEntry =>
  ({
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
    expect(
      auditAudio(manifest, files as readonly string[]),
    ).toEqual(problems);
  });

  it('names an entry that does not match the schema, by its position', () => {
    expect(auditAudio([{ id: 'x' }], [])).toEqual([
      'entry 1: not a valid audio entry (kind, files, source, author, licence, duration, loudness)',
    ]);
  });
});

describe('judgeLoudness (AC4)', () => {
  it('states the music target, Sony ASWG-R001’s portable figure', () => {
    expect(LOUDNESS.music).toEqual({ target: -18, tolerance: 1 });
  });

  it.each([
    [-18, []],
    [-17.0, []],
    [-19.0, []],
    [-16.9, ['harbour-theme: -16.9 LKFS, outside -18 ± 1']],
    [-12, ['harbour-theme: -12.0 LKFS, outside -18 ± 1']],
    [-19.1, ['harbour-theme: -19.1 LKFS, outside -18 ± 1']],
  ] as const)('judges music measured at %d LKFS', (measured, problems) => {
    expect(judgeLoudness(entry({ loudness: measured }), measured)).toEqual(
      problems,
    );
  });

  it('names a recorded loudness more than 0.5 LU from the measured one', () => {
    expect(judgeLoudness(entry({ loudness: -18.2 }), -17.5)).toEqual([
      'harbour-theme: the manifest says -18.2 LKFS, measured -17.5',
    ]);
  });

  it('refuses every sound effect until its range is set', () => {
    expect(LOUDNESS.sfx).toBeNull();
    expect(
      judgeLoudness(entry({ id: 'bell', kind: 'sfx', loudness: -20 }), -20),
    ).toEqual([
      'bell: no loudness range is set for sound effects yet (parked for Shyden, #288)',
    ]);
  });

  it('judges a sound effect inside and outside a stated range', () => {
    const rules = { ...LOUDNESS, sfx: { min: -24, max: -12 } };
    const bell = (l: number) => entry({ id: 'bell', kind: 'sfx', loudness: l });
    expect(judgeLoudness(bell(-20), -20, rules)).toEqual([]);
    expect(judgeLoudness(bell(-10), -10, rules)).toEqual([
      'bell: -10.0 LKFS, outside -24 to -12',
    ]);
    expect(judgeLoudness(bell(-30), -30, rules)).toEqual([
      'bell: -30.0 LKFS, outside -24 to -12',
    ]);
  });
});
