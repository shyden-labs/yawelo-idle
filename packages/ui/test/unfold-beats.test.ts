import { describe, expect, it } from 'vitest';
import { UNFOLD_FLAGS } from '@yawelo-idle/core';
import { OPENING_STEPS, type CoursePack } from '@yawelo-idle/content';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import idEn from '../../content/courses/id-en.json' with { type: 'json' };
import { readPack } from '../src/play-course';
import { BEAT_OF, beatOf } from '../src/unfold-beats';

const PACKS = { 'en-id': readPack(enId), 'id-en': readPack(idEn) } as const;

const CASES = (['en-id', 'id-en'] as const).flatMap((course) =>
  UNFOLD_FLAGS.map((flag) => ({ course, flag })),
);

describe('the beat of each unfolding step', () => {
  it('gives every opening step to exactly one flag', () => {
    expect([...Object.values(BEAT_OF)].sort()).toEqual(
      [...OPENING_STEPS].sort(),
    );
  });

  it.each(CASES)(
    '$course: $flag shows its story line, with its review',
    ({ course, flag }) => {
      const line = PACKS[course].story.find(
        ({ step }) => step === BEAT_OF[flag],
      );
      expect(beatOf(PACKS[course], flag)).toEqual({
        id: line?.id,
        text: line?.text,
        review: line?.review,
      });
      expect(beatOf(PACKS[course], flag).review.status).toMatch(
        /^(claude-checked|native-reviewed)$/,
      );
    },
  );

  it('refuses a pack without the beat, naming it', () => {
    const without: CoursePack = {
      ...PACKS['en-id'],
      story: PACKS['en-id'].story.filter(
        ({ step }) => step !== 'first-encounter',
      ),
    };
    expect(() => beatOf(without, 'encounters')).toThrow(
      'the en-id pack has no first-encounter beat (for encounters)',
    );
  });
});
