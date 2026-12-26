/**
 * Link previews (#966): the `og:` and `twitter:` tags every page carries, so
 * a shared link shows the page's name, the site's approved tagline and a real
 * screenshot of the top of that page (Shyden's ruling, 2026-11-14,
 * shyden-labs/shyden.co.uk#1158). Stub: written for the tests, filled in once
 * they are seen red.
 */
import type { Locale, Page } from './i18n';

export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/** One `<meta>` tag: `og:` tags use `property`, `twitter:` tags use `name`. */
export interface PreviewTag {
  attribute: 'property' | 'name';
  key: string;
  content: string;
}

/** The address a page's preview image is served at, from the site's root. */
export function previewImagePath(_locale: Locale, _page: Page): string {
  return '';
}

/** Every preview tag of a page, in the order the layouts write them. */
export function previewTags(_page: {
  locale: Locale;
  page: Page;
  title: string;
}): PreviewTag[] {
  return [];
}
