import { describe, expect, it } from 'vitest';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import { en, type UiKey } from '../src/i18n/catalogue';

/**
 * A course's story lines are in its source language; their mirror for the
 * other UI language is a UI string, `beat.<course>.<id>` (#115 AC2), so each
 * course's lines have keys of their own (id-en's are #120's). The guard ties
 * the two together (AC4): every line has its key, no key is left without a
 * line, and the key's English is the line itself, so the two cannot drift.
 */
const LINES = enId.story;

const beatKeys = (): string[] =>
  Object.keys(en).filter((key) => key.startsWith('beat.en-id.'));

describe('the en-id story lines in the UI catalogue (#115 AC2, AC4)', () => {
  it('have one key each, and no key is left without a line', () => {
    expect(LINES.length).toBeGreaterThan(0);
    expect(beatKeys().sort()).toEqual(
      LINES.map(({ id }) => `beat.en-id.${id}`).sort(),
    );
  });

  it.each(LINES)(
    'beat.en-id.$id holds the course’s English line',
    ({ id, text }) => {
      expect(en[`beat.en-id.${id}` as UiKey]).toBe(text);
    },
  );
});
