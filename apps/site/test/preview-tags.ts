import { previewTags, type PreviewTag } from '../src/preview';
import type { Locale, Page } from '../src/i18n';

/** Every `og:` and `twitter:` `<meta>` tag in a built page, in order (#966). */
export function previewTagsIn(html: string): string[] {
  return [
    ...html.matchAll(/<meta (?:property="og:|name="twitter:)[^>]*>/g),
  ].map(([tag]) => tag);
}

function escaped(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
}

function rendered({ attribute, key, content }: PreviewTag): string {
  return `<meta ${attribute}="${key}" content="${escaped(content)}">`;
}

/**
 * The tags every page carries, by name and order, written out here so a page
 * with fewer (or none) fails even if `previewTags` itself loses some.
 */
const EVERY_TAG = [
  'og:type',
  'og:site_name',
  'og:title',
  'og:description',
  'og:url',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'og:locale',
  'og:locale:alternate',
  'twitter:card',
];

/** The tags a page in `locale` titled `title` must carry, as Astro writes them. */
export function expectedPreviewTags(
  locale: Locale,
  page: Page,
  title: string,
): string[] {
  const tags = previewTags({ locale, page, title });
  if (tags.map(({ key }) => key).join() !== EVERY_TAG.join())
    throw new Error(
      `previewTags gives ${JSON.stringify(tags.map(({ key }) => key))}, not every tag a page carries`,
    );
  return tags.map(rendered);
}
