import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { committableFiles } from '../unit/tracked-files';
import { auditAudio } from '../../packages/content/src/audio';

/**
 * Every audio file the repository carries is recorded with its source and
 * licence (#288 AC1, AC2): the game's audio lives in one directory with its
 * manifest. The judge's cases are unit tests
 * (packages/content/test/audio.test.ts); the decode and loudness checks run
 * in every browser (tests/engines/audio.spec.ts).
 */

const DIR = 'packages/content/audio/';
/** Generated test tones for the engines spec, our own (CC0), kept apart. */
const TONES = 'tests/engines/audio-tones/';
const AUDIO = /\.(webm|ogg|m4a|mp3|wav|flac|opus|aac)$/i;
/** Audio-only types: WebM also carries video, such as the site's promo. */
const AUDIO_ONLY = /\.(ogg|m4a|mp3|wav|flac|opus|aac)$/i;

describe('the audio intake (#288)', () => {
  it('every game audio file and manifest entry match, with source and licence', () => {
    const manifest = JSON.parse(
      readFileSync(`${DIR}manifest.json`, 'utf8'),
    ) as unknown;
    expect(Array.isArray(manifest), 'the manifest is a list').toBe(true);
    const files = committableFiles()
      .filter((p) => p.startsWith(DIR) && AUDIO.test(p))
      .map((p) => p.slice(DIR.length));
    expect(auditAudio(manifest as unknown[], files)).toEqual([]);
  });

  it('no audio-only file lives anywhere else', () => {
    expect(
      committableFiles().filter(
        (p) => AUDIO_ONLY.test(p) && !p.startsWith(DIR) && !p.startsWith(TONES),
      ),
    ).toEqual([]);
  });
});
