import type { LegalSection } from './copy';

const HEADING = '## ';

/**
 * Reads a legal page's sections from one block of text (#423): "## " opens a
 * heading, and each line under it, blank lines between, is a paragraph.
 * Throws, naming the text, on anything else: words before the first heading,
 * a heading with nothing under it, or a paragraph broken over two lines.
 */
export function sectionsOf(text: string): LegalSection[] {
  const sections: { heading: string; paragraphs: string[] }[] = [];
  let previous = '';
  for (const line of text
    .trim()
    .split('\n')
    .map((l) => l.trim())) {
    if (line.startsWith(HEADING)) {
      sections.push({ heading: line.slice(HEADING.length), paragraphs: [] });
    } else if (line !== '') {
      const current = sections.at(-1);
      if (current === undefined)
        throw new Error(`text before the first heading: "${line}"`);
      if (previous !== '' && !previous.startsWith(HEADING))
        throw new Error(
          `a paragraph spans two lines: "${previous}" then "${line}"`,
        );
      current.paragraphs.push(line);
    }
    previous = line;
  }
  const empty = sections.find((s) => s.paragraphs.length === 0);
  if (empty !== undefined)
    throw new Error(`the heading "${empty.heading}" has no paragraph`);
  return sections;
}
