import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COPY } from '../src/copy';
import type { Locale, Page } from '../src/i18n';
import { inlineTags, startTags } from '../../../tests/inline-tags';
import { expectedPreviewTags, previewTagsIn } from './preview-tags';

/**
 * The built production site (#425 AC6, AC7), read from dist-prod/ after
 * `npm run build:prod` (this workspace's `test` script builds it first): the
 * coming-soon pages with one link to the live roadmap, and the two roadmap
 * pages in their plain frame (Shyden, 2026-11-29: "Link + plain frame").
 * What is checked is what production serves: the files themselves.
 */
const DIST = new URL('../dist-prod/', import.meta.url).pathname;
const HOLDING = new URL('../dist-holding/', import.meta.url).pathname;
const html = (path: string): string => readFileSync(join(DIST, path), 'utf8');

/** The pages production serves, and the address each answers at. */
const PAGES: Record<string, string> = {
  'index.html': '/',
  'id/index.html': '/id/',
  'roadmap.html': '/roadmap',
  'id/roadmap.html': '/id/roadmap',
};
const NOT_FOUND = ['404.html', 'id/404.html'];
const ALL = [...Object.keys(PAGES), ...NOT_FOUND];

/** Each page's links, in order: the frame's, then the page's own. */
const LINKS: Record<string, string[]> = {
  'index.html': ['/id/', '/roadmap'],
  'id/index.html': ['/', '/id/roadmap'],
  'roadmap.html': ['/', '/id/roadmap'],
  'id/roadmap.html': ['/id/', '/roadmap'],
  '404.html': ['/id/', '/'],
  'id/404.html': ['/', '/id/'],
};

const links = (file: string): string[] =>
  [...html(file).matchAll(/<a [^>]*href="([^"]+)"/g)].map(
    ([, href]) => href ?? '',
  );

describe('the built production pages (#425 AC6)', () => {
  it.each(ALL)('builds %s', (file) => {
    expect(existsSync(join(DIST, file))).toBe(true);
  });
});

/** Each production page's language, page and title, for its link preview (#966). */
const PREVIEWED: [string, Locale, Page, string][] = [
  ['index.html', 'en', 'home', COPY.en.titles.home],
  ['id/index.html', 'id', 'home', COPY.id.titles.home],
  ['roadmap.html', 'en', 'roadmap', COPY.en.titles.roadmap],
  ['id/roadmap.html', 'id', 'roadmap', COPY.id.titles.roadmap],
];

describe('the built production pages’ link previews (#966)', () => {
  it.each(PREVIEWED)(
    '%s carries its link preview tags',
    (file, locale, page, title) => {
      expect(previewTagsIn(html(file))).toEqual(
        expectedPreviewTags(locale, page, title),
      );
    },
  );
});

describe('the coming-soon page’s link to the roadmap (#425 AC6)', () => {
  it('links the English home page to the English roadmap, in the approved words', () => {
    expect(html('index.html')).toContain(
      `<a class="roadmap-link" href="/roadmap">${COPY.en.roadmapLink}</a>`,
    );
  });

  it('links the Indonesian home page to the Indonesian roadmap', () => {
    expect(html('id/index.html')).toContain(
      `<a class="roadmap-link" href="/id/roadmap">${COPY.id.roadmapLink}</a>`,
    );
  });

  it('leaves the TEST and dev holding copies without it, since they serve no roadmap', () => {
    expect(readFileSync(join(HOLDING, 'index.html'), 'utf8')).not.toContain(
      'roadmap-link',
    );
  });
});

describe.each(ALL)('the built production page %s', (file) => {
  it('links only pages production serves, in order', () => {
    expect(links(file)).toEqual(LINKS[file]);
  });

  it('needs nothing inline and loads nothing from a data URI, so the CSP holds (#425 AC7)', () => {
    const tags = startTags(html(file));
    // A JSON data block (the board the Worker writes in, #1104) is never run,
    // so the policy does not govern it; every other inline tag counts.
    const dataBlock = (tag: string): boolean =>
      /^<script\b[^>]*\stype="application\/json"/i.test(tag);
    const unsafe = [
      ...inlineTags(tags).filter((tag) => !dataBlock(tag)),
      ...tags.filter((tag) => /=\s*["']?data:/i.test(tag)),
    ];
    expect(unsafe).toEqual([]);
  });
});

describe('every link production serves resolves (#425 AC6)', () => {
  it('names only addresses with a built page', () => {
    const served = new Set(Object.values(PAGES));
    const dead = ALL.flatMap(links).filter((href) => !served.has(href));
    expect(dead).toEqual([]);
  });
});
