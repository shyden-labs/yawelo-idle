import { describe, expect, it } from 'vitest';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import { en, type UiKey } from '../src/i18n/catalogue';

/**
 * A course's story lines are in its source language; their mirror for the
 * other UI language is a UI string, `beat.<id>` (#115 AC2). The guard ties
 * the two together (AC4): every line has its key, no key is left without a
 * line, and the key's English is the line itself, so the two cannot drift.
 */
const LINES = enId.story;

const beatKeys = (): string[] =>
  Object.keys(en).filter((key) => key.startsWith('beat.'));

describe('the en-id story lines in the UI catalogue (#115 AC2, AC4)', () => {
  it('have one key each, and no key is left without a line', () => {
    expect(LINES.length).toBeGreaterThan(0);
    expect(beatKeys().sort()).toEqual(
      LINES.map(({ id }) => `beat.${id}`).sort(),
    );
  });

  it.each(LINES)('beat.$id holds the course’s English line', ({ id, text }) => {
    expect(en[`beat.${id}` as UiKey]).toBe(text);
  });
});
