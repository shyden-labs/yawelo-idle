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

/** The tags a page in `locale` titled `title` must carry, as Astro writes them. */
export function expectedPreviewTags(
  locale: Locale,
  page: Page,
  title: string,
): string[] {
  return previewTags({ locale, page, title }).map(rendered);
}
