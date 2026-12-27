import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import {
  AudioEntrySchema,
  judgeLoudness,
  type AudioEntry,
} from '../../packages/content/src/audio';

/**
 * Every audio file decodes and meets its loudness target in every desktop
 * browser (#288 AC3, AC4). Each entry's first format the engine says it can
 * play is decoded by the engine itself (`decodeAudioData` in an
 * OfflineAudioContext at 48 kHz), and its integrated loudness is measured in
 * the page by the BS.1770-4 function the game ships
 * (packages/content/src/loudness.ts), so no CI image needs ffmpeg.
 *
 * It runs on the game's manifest (empty until #289 picks the set) and on
 * generated test tones (tests/engines/audio-tones/, our own, CC0).
 */

interface LoudnessGlobal {
  yaweloIdleLoudness: {
    integratedLoudness(channels: Float32Array[], rate: number): number;
  };
}

const MIME: Record<string, string> = {
  webm: 'audio/webm; codecs="opus"',
  ogg: 'audio/ogg; codecs="vorbis"',
  m4a: 'audio/mp4; codecs="mp4a.40.2"',
};

const read = (path: string) =>
  (JSON.parse(readFileSync(path, 'utf8')) as unknown[]).map((e) =>
    AudioEntrySchema.parse(e),
  );

const SETS: [string, string, AudioEntry[]][] = [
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
      contents: "export { integratedLoudness } from './loudness';",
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
  for (const entry of entries)
    test(`${what}, ${entry.id}: decodes and meets its loudness`, async ({
      page,
      browserName,
    }) => {
      await page.goto('/');
      await page.addScriptTag({ content: bundle });
      const formats = entry.files.map((f) => ({
        file: f,
        mime: MIME[f.split('.').pop() ?? ''] ?? '',
        base64: readFileSync(`${dir}${f}`).toString('base64'),
      }));
      const result = await page.evaluate(async (files) => {
        const probe = document.createElement('audio');
        const playable = files.find((f) => probe.canPlayType(f.mime) !== '');
        if (playable === undefined) return { error: 'no format is playable' };
        const bytes = Uint8Array.from(atob(playable.base64), (c) =>
          c.charCodeAt(0),
        );
        const context = new OfflineAudioContext(1, 1, 48_000);
        const decoded = await context.decodeAudioData(bytes.buffer);
        const channels = Array.from(
          { length: decoded.numberOfChannels },
          (_, i) => decoded.getChannelData(i),
        );
        const g = globalThis as unknown as LoudnessGlobal;
        return {
          file: playable.file,
          lkfs: g.yaweloIdleLoudness.integratedLoudness(
            channels,
            decoded.sampleRate,
          ),
          seconds: decoded.duration,
        };
      }, formats);
      expect(result, `${browserName}: ${entry.id}`).not.toHaveProperty('error');
      const { file, lkfs, seconds } = result as {
        file: string;
        lkfs: number;
        seconds: number;
      };
      console.log(
        `${browserName} ${entry.id}: ${file} ${lkfs.toFixed(2)} LKFS`,
      );
      expect(
        Math.abs(seconds - entry.duration),
        `${browserName}: ${file} duration`,
      ).toBeLessThan(0.1);
      expect(judgeLoudness(entry, lkfs), `${browserName}: ${file}`).toEqual([]);
    });
