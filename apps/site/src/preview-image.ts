/**
 * The link preview pictures' size and address (#966), apart from the tags in
 * preview.ts so scripts/capture-previews.ts can load them under plain Node:
 * this file imports nothing at run time.
 */
import type { Locale, Page } from './i18n';

export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/** The address a page's preview image is served at, from the site's root. */
export function previewImagePath(locale: Locale, page: Page): string {
  return `/previews/${locale}/${page}.png`;
}
