import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The roadmap page stands alone (#827 AC4, #342 AC9): it imports the
 * coming-soon frame (Holding, production's and dev's alike since #1173) and
 * the voyage map, and none of the home page's sections
 * (#335), so it can be released ahead of the rest of the site (Shyden,
 * 2026-10-24).
 */
const importsOf = (path: string): string[] =>
  [
    ...readFileSync(new URL(path, import.meta.url), 'utf8').matchAll(
      /^\s*import\s[^'"]*['"]([^'"]+)['"]/gm,
    ),
  ].map((match) => match[1] ?? '');

describe('the roadmap page’s imports (#827)', () => {
  it.each(['../pages/roadmap.astro', '../pages/id/roadmap.astro'])(
    'dev’s %s is production’s page in production’s frame (#1173)',
    (page) => {
      const up = page.includes('/id/') ? '../../' : '../';
      expect(importsOf(page)).toEqual([
        `${up}layouts/Holding.astro`,
        `${up}views/RoadmapContent.astro`,
        `${up}roadmap/VoyageMount.astro`,
      ]);
    },
  );

  it('reach nothing of the home page from the content dev and production share (#425)', () => {
    expect(importsOf('./RoadmapContent.astro')).toEqual([
      '../copy',
      '../roadmap/carried',
      '../i18n',
    ]);
  });

  it('reach nothing of the home page from production’s map mount (#425)', () => {
    expect(importsOf('../roadmap/VoyageMount.astro')).toEqual(['./mount']);
    expect(importsOf('../roadmap/mount.ts')).toEqual([
      'svelte',
      '../i18n',
      './VoyageMap.svelte',
    ]);
  });

  it('reach nothing of the home page from the voyage map (#1068)', () => {
    expect(importsOf('../roadmap/VoyageMap.svelte')).toEqual([
      '@yawelo-idle/progress',
      '../copy',
      '../i18n',
      './drawing',
      './features',
      './layout',
      './live',
      './carried',
      './reopen',
      './season',
      './Shape.svelte',
      './stages',
      './summary',
      './updated',
      './voyage',
    ]);
  });

  it('reach nothing of the home page from a shape of the picture (#1068)', () => {
    expect(importsOf('../roadmap/Shape.svelte')).toEqual([
      './drawing',
      './Shape.svelte',
    ]);
  });
});
