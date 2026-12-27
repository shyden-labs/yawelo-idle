/**
 * The audio intake (#288): music and sound effects from CC0 or CC-BY 4.0
 * packs (operator, 2026-10-03, spec D5), each file recorded with its source
 * and licence in `packages/content/audio/manifest.json`.
 *
 * `auditAudio` judges the manifest against the files on disk (AC1 to AC3);
 * `judgeLoudness` judges one entry's measured loudness (AC4), measured where
 * the file is decoded: in each browser of the cross-engine suite.
 */
import { z } from 'zod';

export const AUDIO_LICENCES = ['CC0-1.0', 'CC-BY-4.0'] as const;

export const AudioEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kind: z.enum(['music', 'sfx']),
  /** The Opus-in-WebM or Ogg Vorbis file first, then its AAC fallback. */
  files: z.array(z.string().min(1)).min(1),
  /** The pack's web address. */
  source: z.string(),
  author: z.string().min(1),
  licence: z.string(),
  /** Required for CC-BY-4.0: the credit text shown in the game. */
  attribution: z.string().optional(),
  /** Seconds. */
  duration: z.number().positive(),
  /** Integrated loudness in LKFS, as measured (ITU-R BS.1770-4). */
  loudness: z.number(),
});

export type AudioEntry = z.infer<typeof AudioEntrySchema>;

export interface LoudnessRules {
  music: { target: number; tolerance: number };
  sfx: { min: number; max: number } | null;
}

/**
 * Music: -18 LKFS within 1 LU. Sony's Audio Standards Working Group
 * (ASWG-R001) gives -18 ± 2 LKFS for portable games and -24 ± 2 for
 * consoles (as reported in ITU-T's 2024 workshop document H.SL-ES); the game
 * is played mostly on phones and in browsers, so the portable figure, held to
 * #288's ±1. Sound effects: no standard sets a per-file range, so none is set
 * until Shyden picks one (parked on #288), and every effect is refused.
 */
export const LOUDNESS: LoudnessRules = {
  music: { target: -18, tolerance: 1 },
  sfx: null,
};

/** How far the manifest's recorded loudness may sit from a new measurement. */
const RECORDED_WITHIN = 0.5;

const FIRST_FORMATS = /\.(webm|ogg)$/;
const FALLBACK = /\.m4a$/;

export function auditAudio(
  manifest: readonly unknown[],
  files: readonly string[],
): string[] {
  const problems: string[] = [];
  const named = new Map<string, number>();
  const ids = new Set<string>();
  manifest.forEach((raw, index) => {
    const parsed = AudioEntrySchema.safeParse(raw);
    if (!parsed.success) {
      problems.push(
        `entry ${String(index + 1)}: not a valid audio entry (kind, files, source, author, licence, duration, loudness)`,
      );
      return;
    }
    const e = parsed.data;
    if (ids.has(e.id)) problems.push(`${e.id}: id used twice`);
    ids.add(e.id);
    if (!(AUDIO_LICENCES as readonly string[]).includes(e.licence))
      problems.push(`${e.id}: licence must be ${AUDIO_LICENCES.join(' or ')}`);
    if (e.licence === 'CC-BY-4.0' && (e.attribution ?? '').trim() === '')
      problems.push(`${e.id}: CC-BY-4.0 needs its attribution text`);
    if (!/^https:\/\/\S+$/.test(e.source))
      problems.push(`${e.id}: source must be the pack’s web address`);
    const [first, second, ...rest] = e.files;
    if (
      first === undefined ||
      second === undefined ||
      rest.length > 0 ||
      !FIRST_FORMATS.test(first) ||
      !FALLBACK.test(second)
    )
      problems.push(
        `${e.id}: needs an Opus-in-WebM or Ogg Vorbis file first, then an .m4a fallback`,
      );
    for (const f of e.files) named.set(f, (named.get(f) ?? 0) + 1);
  });
  for (const [f, count] of named) {
    if (count > 1) problems.push(`${f}: named by two entries`);
  }
  for (const f of named.keys()) {
    if (!files.includes(f)) problems.push(`${f}: in the manifest, not on disk`);
  }
  for (const f of files) {
    if (!named.has(f)) problems.push(`${f}: no manifest entry`);
  }
  return problems;
}

const lkfs = (n: number) => n.toFixed(1);

/** What a browser measures of one file: its loudness and its true peak. */
export interface MeasuredLevel {
  readonly loudness: number;
  readonly truePeak: number;
}

/** Judges one entry's measured level by its kind's rule (#288 AC4). */
export function judgeLevel(
  _entry: AudioEntry,
  _measured: MeasuredLevel,
): string[] {
  throw new Error('not written yet (#288)');
}

export function judgeLoudness(
  entry: AudioEntry,
  measured: number,
  rules: LoudnessRules = LOUDNESS,
): string[] {
  const problems: string[] = [];
  if (entry.kind === 'music') {
    const { target, tolerance } = rules.music;
    if (Math.abs(measured - target) > tolerance)
      problems.push(
        `${entry.id}: ${lkfs(measured)} LKFS, outside ${String(target)} ± ${String(tolerance)}`,
      );
  } else if (rules.sfx === null) {
    problems.push(
      `${entry.id}: no loudness range is set for sound effects yet (parked for Shyden, #288)`,
    );
  } else if (measured < rules.sfx.min || measured > rules.sfx.max) {
    problems.push(
      `${entry.id}: ${lkfs(measured)} LKFS, outside ${String(rules.sfx.min)} to ${String(rules.sfx.max)}`,
    );
  }
  if (Math.abs(entry.loudness - measured) > RECORDED_WITHIN)
    problems.push(
      `${entry.id}: the manifest says ${lkfs(entry.loudness)} LKFS, measured ${lkfs(measured)}`,
    );
  return problems;
}
