import { describe, expect, it } from 'vitest';
import { splitAround } from './split-around';

/**
 * A legal line names the support form in its own words; the page turns those
 * words into the link (#423). The phrase must stand in the line exactly once,
 * or the page would link the wrong words or none.
 */
describe('splitAround (#423)', () => {
  it('returns the text before and after the phrase', () => {
    expect(
      splitAround('Ask through the support form today.', 'support form'),
    ).toEqual(['Ask through the ', ' today.']);
  });

  it('keeps an empty side when the phrase opens the text', () => {
    expect(splitAround('support form, please', 'support form')).toEqual([
      '',
      ', please',
    ]);
  });

  it('refuses a text without the phrase, naming both', () => {
    expect(() => splitAround('No link here.', 'support form')).toThrow(
      '"support form" must stand exactly once in "No link here."',
    );
  });

  it('refuses a text holding the phrase twice', () => {
    expect(() =>
      splitAround('support form or support form', 'support form'),
    ).toThrow(
      '"support form" must stand exactly once in "support form or support form"',
    );
  });
});
