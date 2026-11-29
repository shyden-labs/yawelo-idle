import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The roadmap page stands alone (#827 AC4, #342 AC9): it imports the site's
 * base layout and the voyage map, and none of the home page's sections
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
  it('are the base layout, the roadmap’s content, the voyage map, the copy and the locale type', () => {
    expect(importsOf('./Roadmap.astro')).toEqual([
      '../layouts/Base.astro',
      './RoadmapContent.astro',
      '../roadmap/VoyageMap.svelte',
      '../copy',
      '../i18n',
    ]);
  });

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
