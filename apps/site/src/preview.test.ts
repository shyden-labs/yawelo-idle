import { readFileSync, statSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { COPY } from './copy';
import {
  localesOf,
  pagePath,
  PAGES,
  SITE,
  type Locale,
  type Page,
} from './i18n';
import { previewTags } from './preview';
import {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  previewImagePath,
} from './preview-image';

/** Every page in every language it exists in: one preview image each (#966). */
const EVERY_PAGE: [Locale, Page][] = PAGES.flatMap((page) =>
  localesOf(page).map((locale): [Locale, Page] => [locale, page]),
);

/** The preview images are served by the production build, from its public folder. */
const PUBLIC = new URL('../holding/public', import.meta.url).pathname;

const OG_LOCALE: Record<Locale, string> = { en: 'en_GB', id: 'id_ID' };
const FIVE_MB = 5 * 1024 * 1024;

describe('previewImagePath', () => {
  it.each(EVERY_PAGE)('%s %s has its own image address', (locale, page) => {
    expect(previewImagePath(locale, page)).toBe(
      `/previews/${locale}/${page}.png`,
    );
  });
});

describe('previewTags', () => {
  it.each(EVERY_PAGE)(
    '%s %s carries the title, the approved tagline, its address and its image',
    (locale, page) => {
      const other = locale === 'en' ? 'id' : 'en';
      const title = `Title of ${page}`;
      expect(previewTags({ locale, page, title })).toEqual([
        { attribute: 'property', key: 'og:type', content: 'website' },
        { attribute: 'property', key: 'og:site_name', content: 'Yawelo Idle' },
        { attribute: 'property', key: 'og:title', content: title },
        {
          attribute: 'property',
          key: 'og:description',
          content: COPY[locale].tagline,
        },
        {
          attribute: 'property',
          key: 'og:url',
          content: `${SITE}${pagePath(locale, page)}`,
        },
        {
          attribute: 'property',
          key: 'og:image',
          content: `${SITE}/previews/${locale}/${page}.png`,
        },
        { attribute: 'property', key: 'og:image:width', content: '1200' },
        { attribute: 'property', key: 'og:image:height', content: '630' },
        { attribute: 'property', key: 'og:image:alt', content: title },
        { attribute: 'property', key: 'og:locale', content: OG_LOCALE[locale] },
        {
          attribute: 'property',
          key: 'og:locale:alternate',
          content: OG_LOCALE[other],
        },
        {
          attribute: 'name',
          key: 'twitter:card',
          content: 'summary_large_image',
        },
      ]);
    },
  );
});

describe('the committed preview images', () => {
  it.each(EVERY_PAGE)(
    '%s %s is a real 1200×630 picture under 5 MB, not one flat colour',
    (locale, page) => {
      const file = `${PUBLIC}${previewImagePath(locale, page)}`;
      expect(statSync(file).size).toBeLessThan(FIVE_MB);
      const image = PNG.sync.read(readFileSync(file));
      expect([image.width, image.height]).toEqual([
        PREVIEW_WIDTH,
        PREVIEW_HEIGHT,
      ]);
      const first = image.data.readUInt32BE(0);
      let differs = false;
      for (let at = 4; at < image.data.length && !differs; at += 4) {
        differs = image.data.readUInt32BE(at) !== first;
      }
      expect(differs, `${file} is one flat colour`).toBe(true);
    },
  );
});
