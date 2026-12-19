import { describe, expect, it } from 'vitest';
import { COPY } from '../../apps/site/src/copy';

/**
 * The production site's way into the live roadmap (#425). Its Worker's
 * settings are held by site-worker-config.test.ts (#1238).
 */
describe('the coming-soon page’s link to the roadmap (#425 AC6)', () => {
  it('uses the English words Shyden approved on 2026-11-29', () => {
    expect(COPY.en.roadmapLink).toBe('Follow the progress');
  });

  it('uses the Indonesian read back by Google on 2026-11-29', () => {
    expect(COPY.id.roadmapLink).toBe('Ikuti perkembangannya');
  });
});
