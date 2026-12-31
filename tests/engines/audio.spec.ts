import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import {
  AudioEntrySchema,
  judgeLevel,
  type AudioEntry,
} from '../../packages/content/src/audio';

/**
 * Every audio file decodes and meets its level in every desktop browser
 * (#288 AC3, AC4): music its loudness target, a sound effect its true-peak
 * limit. Every format of an entry the engine says it can play is decoded by
 * the engine itself (`decodeAudioData` in an OfflineAudioContext at 48 kHz),
 * and its integrated loudness and true peak are measured in the page by the
 * BS.1770-4 functions the game ships (packages/content/src/loudness.ts), so
 * no CI image needs ffmpeg.
 *
 * It runs on the game's manifest (empty until #289 picks the set) and on
 * generated test tones (tests/engines/audio-tones/, our own, CC0).
 */

interface LoudnessGlobal {
  yaweloIdleLoudness: {
    integratedLoudness(channels: Float32Array[], rate: number): number;
    truePeak(channels: Float32Array[], rate: number): number;
  };
}

const MIME: Record<string, string> = {
  webm: 'audio/webm; codecs="opus"',
  ogg: 'audio/ogg; codecs="vorbis"',
  m4a: 'audio/mp4; codecs="mp4a.40.2"',
};

/**
 * The manifest's entries as written, each with the id its test is named by.
 * Each is checked against the schema inside its own test, so an entry the
 * schema refuses fails by name and never stops the others being listed.
 */
const read = (path: string) =>
  (JSON.parse(readFileSync(path, 'utf8')) as unknown[]).map((raw) => ({
    raw,
    id: String((raw as { id?: unknown } | null)?.id),
  }));

const SETS: [string, string, { raw: unknown; id: string }[]][] = [
  [
    'packages/content/audio/',
    'the game',
    read('packages/content/audio/manifest.json'),
  ],
  [
    'tests/engines/audio-tones/',
    'a test tone',
    read('tests/engines/audio-tones/tones.json'),
  ],
];

let bundle = '';

test.beforeAll(async () => {
  const result = await build({
    stdin: {
      contents: "export { integratedLoudness, truePeak } from './loudness';",
      resolveDir: 'packages/content/src',
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'yaweloIdleLoudness',
    platform: 'browser',
    logLevel: 'error',
  });
  bundle = result.outputFiles[0]?.text ?? '';
  expect(bundle).toContain('yaweloIdleLoudness');
});

for (const [dir, what, entries] of SETS)
  for (const { raw, id } of entries)
    test(`${what}, ${id}: decodes and meets its level`, async ({
      page,
      browserName,
    }) => {
      const entry: AudioEntry = AudioEntrySchema.parse(raw);
      await page.goto('/');
      await page.addScriptTag({ content: bundle });
      const formats = entry.files.map((f) => ({
        file: f,
        mime: MIME[f.split('.').pop() ?? ''] ?? '',
        base64: readFileSync(`${dir}${f}`).toString('base64'),
      }));
      const results = await page.evaluate(async (files) => {
        const probe = document.createElement('audio');
        const g = globalThis as unknown as LoudnessGlobal;
        const out: {
          file: string;
          lkfs: number;
          dbtp: number;
          seconds: number;
        }[] = [];
        for (const f of files.filter((f) => probe.canPlayType(f.mime) !== '')) {
          const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
          const context = new OfflineAudioContext(1, 1, 48_000);
          const decoded = await context.decodeAudioData(bytes.buffer);
          const channels = Array.from(
            { length: decoded.numberOfChannels },
            (_, i) => decoded.getChannelData(i),
          );
          out.push({
            file: f.file,
            lkfs: g.yaweloIdleLoudness.integratedLoudness(
              channels,
              decoded.sampleRate,
            ),
            dbtp: g.yaweloIdleLoudness.truePeak(channels, decoded.sampleRate),
            seconds: decoded.duration,
          });
        }
        return out;
      }, formats);
      // Every engine plays at least one of the file's formats (AC3), and
      // each format it plays decodes and is measured.
      expect(
        results.length,
        `${browserName}: a playable format`,
      ).toBeGreaterThan(0);
      for (const { file, lkfs, dbtp, seconds } of results) {
        console.log(
          `${browserName} ${entry.id}: ${file} ${lkfs.toFixed(2)} LKFS, ${dbtp.toFixed(2)} dBTP`,
        );
        expect(
          Math.abs(seconds - entry.duration),
          `${browserName}: ${file} duration`,
        ).toBeLessThan(0.1);
        expect
          .soft(
            judgeLevel(entry, { loudness: lkfs, truePeak: dbtp }),
            `${browserName}: ${file}`,
          )
          .toEqual([]);
      }
    });
