/**
 * The player's lifetime stats as rows a screen can show (parent §4.8, #300):
 * every stat there is, each with whether it is still locked. A stat about a
 * system, item or destination the player has not met is locked and carries no
 * value, so no screen can spoil it. What has been met is judged by the same
 * unfold flags as the tabs, and by the route.
 */
import type { Course } from './course.ts';
import { Num } from './num.ts';
import { RANKS } from './memory.ts';
import type { Rank } from './balance.ts';
import type { GameState } from './state.ts';

/** The stats, grouped as the Stats screen shows them. */
export const STAT_GROUPS = {
  course: ['startedAt', 'opens', 'weeksPlayed'],
  understanding: [
    'earned',
    'earnedAway',
    'listens',
    'earnedByListening',
    'peakRate',
    'spentOnEncounters',
    'spentOnWords',
  ],
  insight: ['insightEarned', 'insightSpent'],
  encounters: ['boughtByPlayer', 'boughtByPemandu'],
  words: ['wordsHeld', 'wordsAtRank', 'lapses', 'rankAt'],
  reviews: [
    'reviewsAnswered',
    'reviewsCorrect',
    'answeredByPrompt',
    'correctByPrompt',
    'responseMs',
    'masteryReviews',
  ],
  practice: ['practiceAnswered', 'practiceCorrect'],
  journeys: ['journeysStarted', 'journeysCollected', 'newCards', 'repeatCards'],
  grammar: ['grammarNodes'],
  upgrades: ['upgradeLevels'],
  pemandu: ['pemanduPurchases', 'pemanduOnMs'],
  voyage: [
    'placesVisited',
    'reachedAt',
    'sincePrevious',
    'stampsEarned',
    'finaleAt',
    'replays',
  ],
} as const;
export type StatGroup = keyof typeof STAT_GROUPS;
export type StatId = (typeof STAT_GROUPS)[StatGroup][number];

/** An unlocked stat's value, by how it reads. */
export type StatValue =
  | { readonly kind: 'count'; readonly value: number }
  | { readonly kind: 'amount'; readonly value: Num }
  | { readonly kind: 'perSecond'; readonly value: Num }
  /** A wall time. */
  | { readonly kind: 'time'; readonly value: number }
  /** A length of time, in ms. */
  | { readonly kind: 'duration'; readonly value: Num };

/** One row: a stat, or one of a stat's items (an Encounter, a destination). */
export type Stat = {
  readonly group: StatGroup;
  readonly id: StatId;
  /** The id of what the row is about, for a stat kept per item. */
  readonly item?: string;
} & (
  | { readonly locked: true }
  | { readonly locked: false; readonly value: StatValue }
);

/** How many words are held at each rank. */
export function wordsByRank(state: GameState): Readonly<Record<Rank, number>> {
  state;
  return Object.fromEntries(RANKS.map((rank) => [rank, -1])) as Record<
    Rank,
    number
  >;
}

/** How many destinations have been visited, the one the player is at included. */
export function placesVisited(state: GameState): number {
  state;
  return -1;
}

/** How many different culture cards are held. */
export function cardsHeld(state: GameState): number {
  state;
  return -1;
}

/** Every stat of `state`'s course, in the order a screen shows them. */
export function statsView(course: Course, state: GameState): readonly Stat[] {
  course;
  state;
  return [];
}
