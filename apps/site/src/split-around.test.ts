import { describe, expect, it } from 'vitest';
import { splitAround } from './split-around';

/**
 * The privacy notice names the support form in its own words, and the page
 * links those words (#423). splitAround gives the text on each side of them,
 * and refuses a line where they do not stand exactly once: a missing phrase
 * would draw no link, a doubled one a link on the wrong words.
 */
describe('splitAround (#423)', () => {
  it('gives the text before and after the phrase', () => {
    expect(
      splitAround('Write to the support form now.', 'support form'),
    ).toEqual(['Write to the ', ' now.']);
  });

  it('gives an empty end when the phrase closes the text', () => {
    expect(splitAround('Go to the support form', 'support form')).toEqual([
      'Go to the ',
      '',
    ]);
  });

  it('gives an empty start when the phrase opens the text', () => {
    expect(splitAround('support form first', 'support form')).toEqual([
      '',
      ' first',
    ]);
  });

  it('refuses a text that lacks the phrase, quoting both', () => {
    expect(() => splitAround('Nothing to link.', 'support form')).toThrow(
      '"support form" must stand exactly once in "Nothing to link."',
    );
  });

  it('refuses a text that holds the phrase twice, quoting both', () => {
    expect(() =>
      splitAround('the support form, the support form', 'support form'),
    ).toThrow(
      '"support form" must stand exactly once in "the support form, the support form"',
    );
  });

  it('refuses overlapping repeats of the phrase', () => {
    expect(() => splitAround('aaa', 'aa')).toThrow(
      '"aa" must stand exactly once in "aaa"',
    );
  });
});
