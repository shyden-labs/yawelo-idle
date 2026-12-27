/**
 * The player's lifetime stats as rows a screen can show (parent §4.8, #300):
 * every stat there is, each with whether it is still locked. A stat about a
 * system, item or destination the player has not met is locked and carries no
 * value, so no screen can spoil it. What has been met is judged by the same
 * unfold flags as the tabs, and by the route.
 */
import { automationUnlocked } from './automation.ts';
import { BALANCE, JOURNEY_DURATION_IDS, type Rank } from './balance.ts';
import type { WallMs } from './clock.ts';
import type { Course } from './course.ts';
import { PROMPT_TYPES } from './events.ts';
import { RANKS } from './memory.ts';
import { Num, type NumTuple } from './num.ts';
import { rateAt } from './production.ts';
import { countOf, statsNow } from './record.ts';
import { regionsReached, route } from './route.ts';
import type { GameState } from './state.ts';
import type { Stats } from './stats.ts';
import { unfold, type Unfold } from './unfold.ts';
import { upgradeCatalogue, upgradeLevel } from './upgrades.ts';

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
  const held: Record<Rank, number> = {
    heard: 0,
    recognised: 0,
    recalled: 0,
    fluent: 0,
    mastered: 0,
  };
  for (const { rank } of Object.values(state.words)) held[rank] += 1;
  return held;
}

/** How many destinations have been visited, the one the player is at included. */
export function placesVisited(state: GameState): number {
  return state.layers.sail.own.reached + 1;
}

/** How many different culture cards are held. */
export function cardsHeld(state: GameState): number {
  return state.cards.length;
}

const count = (value: number): StatValue => ({ kind: 'count', value });
const amount = (tuple: NumTuple): StatValue => ({
  kind: 'amount',
  value: Num.fromTuple(tuple),
});
const duration = (ms: number): StatValue => ({
  kind: 'duration',
  value: Num.from(ms),
});

const sum = (counts: readonly number[]): number =>
  counts.reduce((total, each) => total + each, 0);

/** What has been met, so which stats may show. */
interface Met extends Unfold {
  readonly practice: boolean;
  readonly pemandu: boolean;
  readonly stamps: boolean;
  /** Regions reached, counted from the first. */
  readonly regions: number;
}

function met(course: Course, state: GameState): Met {
  return {
    ...unfold(course, state),
    practice: Object.keys(state.words).length > 0,
    pemandu: automationUnlocked(course, state),
    stamps: state.layers.sail.earned > 0,
    regions: regionsReached(course, state),
  };
}

/** A row before its group is named: its value, or `undefined` while locked. */
interface Row {
  readonly id: StatId;
  readonly item?: string;
  readonly value: StatValue | undefined;
}

/** A row that shows `value` once `shown`; one never reached has no value. */
function one(
  id: StatId,
  shown: boolean,
  value: StatValue | undefined,
  item?: string,
): Row {
  const row = { id, value: shown ? value : undefined };
  return item === undefined ? row : { ...row, item };
}

/** A wall time's row: locked until it has happened. */
function time(
  id: StatId,
  shown: boolean,
  wall: WallMs | null | undefined,
  item?: string,
): Row {
  const happened = wall === null || wall === undefined ? undefined : wall;
  return one(
    id,
    shown,
    happened === undefined ? undefined : { kind: 'time', value: happened },
    item,
  );
}

function understandingRows(stats: Stats, met: Met, rate: Num): readonly Row[] {
  const peak = Num.fromTuple(stats.peakRate);
  return [
    one('earned', true, amount(stats.earned)),
    one('earnedAway', true, amount(stats.earnedAway)),
    one('listens', true, count(stats.listens)),
    one('earnedByListening', true, {
      kind: 'amount',
      value: Num.mul(
        Num.from(stats.listens),
        Num.from(BALANCE.listen.understandingPerTap),
      ),
    }),
    one('peakRate', true, {
      kind: 'perSecond',
      value: Num.cmp(peak, rate) < 0 ? rate : peak,
    }),
    one('spentOnEncounters', met.encounters, amount(stats.spentOnEncounters)),
    one('spentOnWords', met.words, amount(stats.spentOnWords)),
  ];
}

function encounterRows(course: Course, stats: Stats, met: Met): readonly Row[] {
  return (['boughtByPlayer', 'boughtByPemandu'] as const).flatMap((id) =>
    course.regions.flatMap(({ encounters }, region) =>
      encounters.map((encounter) =>
        one(
          id,
          met.encounters &&
            region < met.regions &&
            (id === 'boughtByPlayer' || met.pemandu),
          count(countOf(stats[id], encounter.id)),
          encounter.id,
        ),
      ),
    ),
  );
}

function wordRows(state: GameState, stats: Stats, met: Met): readonly Row[] {
  const byRank = wordsByRank(state);
  const words = Object.values(state.words);
  return [
    one('wordsHeld', met.words, count(words.length)),
    ...RANKS.map((rank) =>
      one(
        'wordsAtRank',
        rank === 'heard' ? met.words : stats.rankAt[rank] !== null,
        count(byRank[rank]),
        rank,
      ),
    ),
    one('lapses', met.review, count(sum(words.map(({ card }) => card.lapses)))),
    ...RANKS.flatMap((rank) =>
      rank === 'heard'
        ? []
        : [time('rankAt', met.review, stats.rankAt[rank], rank)],
    ),
  ];
}

function reviewRows({ reviews, ...stats }: Stats, met: Met): readonly Row[] {
  const tallies = PROMPT_TYPES.map((type) => reviews[type]);
  const perPrompt = (
    id: 'answeredByPrompt' | 'correctByPrompt',
    of: 'answered' | 'correct',
  ): readonly Row[] =>
    PROMPT_TYPES.map((type) =>
      one(id, met.review, count(reviews[type][of]), type),
    );
  return [
    one(
      'reviewsAnswered',
      met.review,
      count(sum(tallies.map(({ answered }) => answered))),
    ),
    one(
      'reviewsCorrect',
      met.review,
      count(sum(tallies.map(({ correct }) => correct))),
    ),
    ...perPrompt('answeredByPrompt', 'answered'),
    ...perPrompt('correctByPrompt', 'correct'),
    one('responseMs', met.review, {
      kind: 'duration',
      value: Num.fromTuple(stats.responseMs),
    }),
    one('masteryReviews', met.review, count(stats.masteryReviews)),
  ];
}

function journeyRows(state: GameState, stats: Stats, met: Met): readonly Row[] {
  // Every card held was brought back by a Journey, once.
  const found = cardsHeld(state);
  return [
    ...JOURNEY_DURATION_IDS.map((id) =>
      one(
        'journeysStarted',
        met.journeys,
        count(stats.journeysStarted[id]),
        id,
      ),
    ),
    one('journeysCollected', met.journeys, count(found + stats.repeatCards)),
    one('newCards', met.culture, count(found)),
    one('repeatCards', met.culture, count(stats.repeatCards)),
  ];
}

function grammarRows(
  course: Course,
  state: GameState,
  met: Met,
): readonly Row[] {
  const opened = met.regions >= BALANCE.grammar.opensAtRegion;
  return course.regions.flatMap(({ grammarNodes }, region) =>
    grammarNodes.map(({ id }) =>
      one(
        'grammarNodes',
        opened && region < met.regions,
        count(state.grammar.includes(id) ? 1 : 0),
        id,
      ),
    ),
  );
}

function upgradeRows(
  course: Course,
  state: GameState,
  met: Met,
): readonly Row[] {
  return upgradeCatalogue(course).map(({ id, currency }) =>
    one(
      'upgradeLevels',
      currency === 'stamps' ? met.stamps : met.upgrades,
      count(upgradeLevel(state, id)),
      id,
    ),
  );
}

function voyageRows(
  course: Course,
  state: GameState,
  stats: Stats,
  met: Met,
): readonly Row[] {
  const ids = route(course).map(({ destination }) => destination.id);
  const reachedAt = (id: string): WallMs | undefined =>
    Object.hasOwn(stats.reachedAt, id) ? stats.reachedAt[id] : undefined;
  return [
    one('placesVisited', met.goal, count(placesVisited(state))),
    ...ids.map((id) => time('reachedAt', met.goal, reachedAt(id), id)),
    ...ids.slice(1).map((id, index) => {
      const [before, then] = [reachedAt(ids[index] ?? ''), reachedAt(id)];
      const known = before !== undefined && then !== undefined;
      return one(
        'sincePrevious',
        met.goal,
        known ? duration(then - before) : undefined,
        id,
      );
    }),
    one('stampsEarned', met.stamps, count(state.layers.sail.earned)),
    time('finaleAt', state.layers.sail.own.finale, stats.finaleAt),
    ...ids.map((id) =>
      one(
        'replays',
        state.layers.sail.own.finale,
        count(countOf(state.layers.sail.own.replays, id)),
        id,
      ),
    ),
  ];
}

/** Every stat of `state`'s course, in the order a screen shows them. */
export function statsView(course: Course, state: GameState): readonly Stat[] {
  const stats = statsNow(course, state);
  const has = met(course, state);
  const rows: Readonly<Record<StatGroup, readonly Row[]>> = {
    course: [
      time('startedAt', true, stats.startedAt),
      one('opens', true, count(stats.opens)),
      one('weeksPlayed', true, count(stats.weeksPlayed)),
    ],
    understanding: understandingRows(
      stats,
      has,
      rateAt(course, state, state.sim),
    ),
    insight: [
      one('insightEarned', has.upgrades, amount(stats.insightEarned)),
      one('insightSpent', has.upgrades, amount(stats.insightSpent)),
    ],
    encounters: encounterRows(course, stats, has),
    words: wordRows(state, stats, has),
    reviews: reviewRows(stats, has),
    practice: [
      one('practiceAnswered', has.practice, count(stats.practice.answered)),
      one('practiceCorrect', has.practice, count(stats.practice.correct)),
    ],
    journeys: journeyRows(state, stats, has),
    grammar: grammarRows(course, state, has),
    upgrades: upgradeRows(course, state, has),
    pemandu: [
      one(
        'pemanduPurchases',
        has.pemandu,
        count(sum(Object.values(stats.boughtByPemandu))),
      ),
      one('pemanduOnMs', has.pemandu, duration(stats.pemanduOnMs)),
    ],
    voyage: voyageRows(course, state, stats, has),
  };
  return (Object.keys(STAT_GROUPS) as StatGroup[]).flatMap((group) =>
    rows[group].map(({ value, ...row }): Stat =>
      value === undefined
        ? { ...row, group, locked: true }
        : { ...row, group, locked: false, value },
    ),
  );
}
