import { describe, expect, it } from 'vitest';
import {
  licenceCheck,
  missingEvidence,
  reviewSchema,
} from '@yawelo-idle/content';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import idEn from '../../content/courses/id-en.json' with { type: 'json' };
import { en } from '../src/i18n/catalogue';
import { storyMirrors } from '../src/i18n/story';

/**
 * A course's story lines are in its source language; each line's mirror for
 * the other UI language is a UI string (#115 AC2), kept by course and line
 * id in `storyMirrors`: en-id's lines are English with Indonesian mirrors
 * (#115), id-en's are Indonesian with English mirrors (#120). They stay out of the catalogue,
 * which the first-launch screen loads, so its first paint keeps to its budget
 * (#123 AC4). The guard ties mirrors to lines (AC4): every line has its
 * mirror and no mirror is left without a line. Each mirror is then checked
 * as the catalogue's strings are (#104).
 */
const sorted = (list: readonly string[]): string[] => [...list].sort();

/** Each course with its story lines and the language its mirrors are in. */
const COURSES = [
  { course: 'en-id', lines: enId.story, other: 'Indonesian' },
  { course: 'id-en', lines: idEn.story, other: 'English' },
] as const;

describe.each(COURSES)(
  'the $course story lines’ $other mirrors (#115, #120 AC2, AC4)',
  ({ course, lines }) => {
    const MIRRORS = storyMirrors[course];
    const LINES = lines;
    it('are one for each line, and none is left without a line', () => {
      expect(LINES.length).toBeGreaterThan(0);
      expect(sorted(Object.keys(MIRRORS))).toEqual(
        sorted(LINES.map(({ id }) => id)),
      );
    });

    it('are not in the catalogue the first-launch screen loads (#123 AC4)', () => {
      expect(Object.keys(en).filter((key) => key.startsWith('beat.'))).toEqual(
        [],
      );
    });

    it('pass the licence guard, every one judged', () => {
      const items = Object.entries(MIRRORS).map(
        ([id, { source, licence }]) => ({
          id,
          source,
          licence,
        }),
      );
      expect(licenceCheck('ui', items).errors).toEqual([]);
      expect(licenceCheck('ui', items).judged).toBe(LINES.length);
    });
  },
);

describe.each(
  COURSES.flatMap(({ course, lines }) =>
    lines.map(({ id, text }) => ({ course, id, text })),
  ),
)('$course story line $id', ({ course, id, text }) => {
  const MIRRORS = storyMirrors[course];
  const mirror = (): NonNullable<(typeof MIRRORS)[string]> => {
    const found = MIRRORS[id];
    if (found === undefined) throw new Error(`no mirror for ${id}`);
    return found;
  };

  it('has a mirror of one line, not empty', () => {
    expect(mirror().text).toMatch(/^[^\r\n]*\S[^\r\n]*$/);
  });

  it('has a mirror that differs from its line', () => {
    expect(mirror().text).not.toBe(text);
  });

  it('carries a well-formed review block', () => {
    expect(reviewSchema.safeParse(mirror().review).success).toBe(true);
  });

  it('is claude-checked or native-reviewed, so it can ship', () => {
    expect(['claude-checked', 'native-reviewed']).toContain(
      mirror().review.status,
    );
  });

  it('carries its full evidence, a label audit included when short (AC5)', () => {
    expect(missingEvidence(mirror().review, mirror().text)).toEqual([]);
  });

  it('is original work under CC-BY-NC-SA-4.0', () => {
    expect([mirror().source, mirror().licence]).toEqual([
      'original',
      'CC-BY-NC-SA-4.0',
    ]);
  });
});
