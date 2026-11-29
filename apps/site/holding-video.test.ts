import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { copyHoldingVideo, HOLDING_VIDEO, holdingVideo } from './holding-video';

describe('copyHoldingVideo (#1173)', () => {
  it('puts the coming-soon page’s play rule into the built site, unchanged', () => {
    const dir = mkdtempSync(join(tmpdir(), 'site-video-'));
    copyHoldingVideo(dir);
    expect(readFileSync(join(dir, 'holding-video.js'), 'utf8')).toBe(
      readFileSync(HOLDING_VIDEO, 'utf8'),
    );
  });
});

describe('the holdingVideo integration (#1173)', () => {
  it('copies the play rule into the folder the build finished in', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'site-video-hook-'));
    const done = holdingVideo().hooks['astro:build:done'];
    await done?.({ dir: pathToFileURL(`${dir}/`) } as Parameters<
      NonNullable<typeof done>
    >[0]);
    expect(readFileSync(join(dir, 'holding-video.js'), 'utf8')).toBe(
      readFileSync(HOLDING_VIDEO, 'utf8'),
    );
  });
});
