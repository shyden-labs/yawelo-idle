/**
 * The story beat each unfolding step shows (#130 AC4, spec §4 "each reveal
 * comes with a one-line narrative beat"): an unfold flag names the opening
 * step whose story line tells it.
 */
import type { UnfoldFlag } from '@yawelo-idle/core';
import type { CoursePack, OPENING_STEPS, Review } from '@yawelo-idle/content';

export type OpeningStep = (typeof OPENING_STEPS)[number];

/** A story line as a beat: its text in the course's source language, and its review. */
export interface Beat {
  readonly id: string;
  readonly text: string;
  readonly review: Review;
}

export const BEAT_OF: Readonly<Record<UnfoldFlag, OpeningStep>> = {
  listen: 'first-phrase',
  encounters: 'first-encounter',
  words: 'first-word',
  review: 'review-appears',
  upgrades: 'upgrades-appear',
  journeys: 'first-journey',
  culture: 'culture-appears',
  goal: 'set-sail-preview',
};

/** The beat `flag` shows in `pack`; refuses a pack without it, by name. */
export function beatOf(pack: CoursePack, flag: UnfoldFlag): Beat {
  const step = BEAT_OF[flag];
  const line = pack.story.find((story) => story.step === step);
  if (line === undefined) {
    throw new Error(`the ${pack.id} pack has no ${step} beat (for ${flag})`);
  }
  return { id: line.id, text: line.text, review: line.review };
}
