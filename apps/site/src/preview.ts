/**
 * Link previews (#966): the `og:` and `twitter:` tags every page carries, so
 * a shared link shows the page's name, the site's approved tagline and a real
 * screenshot of the top of that page (Shyden's ruling, 2026-11-14,
 * shyden-labs/shyden.co.uk#1158). Every word is copy already approved in
 * both languages: the image's alt text is the page's own title, so nothing
 * new needs translating. scripts/capture-previews.ts takes the pictures.
 */
import { COPY } from './copy';
import { otherLocale, pagePath, SITE, type Locale, type Page } from './i18n';
import {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  previewImagePath,
} from './preview-image';

/** Open Graph names a language with its region (ogp.me, `og:locale`). */
const OG_LOCALE: Record<Locale, string> = { en: 'en_GB', id: 'id_ID' };

/** One `<meta>` tag: `og:` tags use `property`, `twitter:` tags use `name`. */
export interface PreviewTag {
  attribute: 'property' | 'name';
  key: string;
  content: string;
}

const og = (key: string, content: string): PreviewTag => ({
  attribute: 'property',
  key,
  content,
});

/** Every preview tag of a page, in the order the layouts write them. */
export function previewTags({
  locale,
  page,
  title,
}: {
  locale: Locale;
  page: Page;
  title: string;
}): PreviewTag[] {
  return [
    og('og:type', 'website'),
    og('og:site_name', 'Yawelo Idle'),
    og('og:title', title),
    og('og:description', COPY[locale].tagline),
    og('og:url', `${SITE}${pagePath(locale, page)}`),
    og('og:image', `${SITE}${previewImagePath(locale, page)}`),
    og('og:image:width', String(PREVIEW_WIDTH)),
    og('og:image:height', String(PREVIEW_HEIGHT)),
    og('og:image:alt', title),
    og('og:locale', OG_LOCALE[locale]),
    og('og:locale:alternate', OG_LOCALE[otherLocale(locale)]),
    { attribute: 'name', key: 'twitter:card', content: 'summary_large_image' },
  ];
}
