import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyHoldingVideo, HOLDING_VIDEO } from './holding-video';

describe('copyHoldingVideo (#1173)', () => {
  it('puts the coming-soon page’s play rule into the built site, unchanged', () => {
    const dir = mkdtempSync(join(tmpdir(), 'site-video-'));
    copyHoldingVideo(dir);
    expect(readFileSync(join(dir, 'holding-video.js'), 'utf8')).toBe(
      readFileSync(HOLDING_VIDEO, 'utf8'),
    );
  });
});
