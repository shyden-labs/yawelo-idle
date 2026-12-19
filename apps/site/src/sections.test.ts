import { describe, expect, it } from 'vitest';
import { sectionsOf } from './sections';

/**
 * A legal page's sections are written as one block of text per language
 * (#423): a line starting "## " is a heading, and the lines under it,
 * separated by blank lines, are its paragraphs. The two languages then share
 * no repeated code shape (SonarCloud's duplication gate on PR #1248).
 */
describe('sectionsOf (#423)', () => {
  it('reads each heading and the paragraphs under it', () => {
    expect(
      sectionsOf(`
## First
One.

Two.

## Second
Three.
`),
    ).toEqual([
      { heading: 'First', paragraphs: ['One.', 'Two.'] },
      { heading: 'Second', paragraphs: ['Three.'] },
    ]);
  });

  it('keeps a paragraph whole, quotes and all', () => {
    expect(sectionsOf(`## Q\nIt's "here", isn't it?`)).toEqual([
      { heading: 'Q', paragraphs: [`It's "here", isn't it?`] },
    ]);
  });

  it('refuses text before the first heading, naming it', () => {
    expect(() => sectionsOf('Stray.\n\n## H\nText.')).toThrow(
      'text before the first heading: "Stray."',
    );
  });

  it('refuses a heading with nothing under it, naming it', () => {
    expect(() => sectionsOf('## Empty\n\n## Full\nText.')).toThrow(
      'the heading "Empty" has no paragraph',
    );
  });

  it('refuses a paragraph broken over two lines, naming them', () => {
    expect(() => sectionsOf('## H\nOne line\nand another.')).toThrow(
      'a paragraph spans two lines: "One line" then "and another."',
    );
  });
});
