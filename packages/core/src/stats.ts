/**
 * The lifetime counters a course's state carries (parent §4.8, #300). Each is
 * changed beside what it counts: an action counts what it does, and `apply`
 * what only the event knows (`record.ts`), so a replay rebuilds them exactly.
 *
 * What the state already keeps for good is not counted again: words held and
 * their lapses, cards held, stamps earned, upgrade levels, grammar nodes and
 * homecomings are read from where they are (`stats-view.ts`).
 */
import type { JourneyDurationId, Rank } from './balance.ts';
import type { WallMs } from './clock.ts';
import type { PromptType } from './events.ts';
import { Num, type NumTuple } from './num.ts';

/** Answers given, and how many were right. */
export interface Tally {
  readonly answered: number;
  readonly correct: number;
}

/** Every rank a word can be raised to; it is picked up at `heard`. */
export type EarnedRank = Exclude<Rank, 'heard'>;

export interface Stats {
  /** The wall time of the first event; null before it. */
  readonly startedAt: WallMs | null;
  /** `resume` events. */
  readonly opens: number;
  /** Distinct ISO weeks (UTC) with an open, never an unbroken streak (H18). */
  readonly weeksPlayed: number;
  /** The last week counted, so an open in the same one adds nothing. */
  readonly lastWeek: number | null;
  /**
   * Understanding ever earned, produced, tapped or brought back by a Journey,
   * at the anchor, as `anchor.understanding` is. A sail's starting grant is a
   * gift and is not counted.
   */
  readonly earned: NumTuple;
  /** `earned` as it stood at the last event: an open's share starts here. */
  readonly earnedAtEvent: NumTuple;
  /** Understanding earned between an event and the `resume` after it. */
  readonly earnedAway: NumTuple;
  readonly listens: number;
  /** The highest rate held at any event, before it or after it. */
  readonly peakRate: NumTuple;
  readonly spentOnEncounters: NumTuple;
  readonly spentOnWords: NumTuple;
  readonly insightEarned: NumTuple;
  readonly insightSpent: NumTuple;
  /** Encounters the player bought, by id, over every run. */
  readonly boughtByPlayer: Readonly<Record<string, number>>;
  /** Encounters Pemandu bought, by id, over every run. */
  readonly boughtByPemandu: Readonly<Record<string, number>>;
  readonly reviews: Readonly<Record<PromptType, Tally>>;
  /** The time every review took to answer, added up, in ms. */
  readonly responseMs: NumTuple;
  /** Correct reviews that left their word Mastered: the Scholar score (§10.1). */
  readonly masteryReviews: number;
  /** Practice answers, which are never reviews. */
  readonly practice: Tally;
  /** The wall time any word first reached each rank; null until one does. */
  readonly rankAt: Readonly<Record<EarnedRank, WallMs | null>>;
  readonly journeysStarted: Readonly<Record<JourneyDurationId, number>>;
  /** Journeys that brought back a card already held. */
  readonly repeatCards: number;
  /** Simulated time Pemandu has been on, at the anchor, in ms. */
  readonly pemanduOnMs: number;
  /** The wall time each destination was first reached, by id. */
  readonly reachedAt: Readonly<Record<string, WallMs>>;
  /** The wall time of the finale; null until it. */
  readonly finaleAt: WallMs | null;
}

/** The counters of a game no event has happened in. */
export function initialStats(): Stats {
  const zero = Num.toTuple(Num.from(0));
  const none: Tally = { answered: 0, correct: 0 };
  return {
    startedAt: null,
    opens: 0,
    weeksPlayed: 0,
    lastWeek: null,
    earned: zero,
    earnedAtEvent: zero,
    earnedAway: zero,
    listens: 0,
    peakRate: zero,
    spentOnEncounters: zero,
    spentOnWords: zero,
    insightEarned: zero,
    insightSpent: zero,
    boughtByPlayer: {},
    boughtByPemandu: {},
    reviews: { choice: none, typed: none, tiles: none },
    responseMs: zero,
    masteryReviews: 0,
    practice: none,
    rankAt: { recognised: null, recalled: null, fluent: null, mastered: null },
    journeysStarted: { tutorial: 0, '2h': 0, '4h': 0, '8h': 0, '24h': 0 },
    repeatCards: 0,
    pemanduOnMs: 0,
    reachedAt: {},
    finaleAt: null,
  };
}
