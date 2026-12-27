/**
 * Set Sail (parent §4.4, M1 design §5, #31): the run's goal, the stamps a
 * sail pays, the order destinations unlock in, and the preview the player
 * sees before confirming (DN3).
 *
 * Destination `i` (its number on the route) needs `U_goal(i)`, the `i`-th
 * entry of `BALANCE.sail.goals` (#35), times `1.5^homecomings` on a later
 * voyage (#1368), earned this run, and `words(i)` of
 * its own lexicon held. `U_run` is what is held plus what this run spent, so
 * buying never moves the goal away. A sail pays
 * `floor(k · sqrt(U_run / goal))` stamps; `Math.sqrt` is correctly rounded on
 * every engine, so the gain is the same everywhere. It resets Encounters and
 * Understanding and nothing else: the layer is data (`BALANCE.prestige.sail`)
 * and the framework in `prestige.ts` applies its resets, pay and preview (#1366).
 *
 * A sail goes to the next destination, if its region is playable. There is
 * none from the voyage's last destination: the voyage ends there with a
 * homecoming (`homecoming.ts`, #1368), which replaced M1's Mastery mode.
 */
import { BALANCE } from './balance.ts';
import type { Course } from './course.ts';
import { Num } from './num.ts';
import { applyResets, layerGain, layerPreview, payLayer } from './prestige.ts';
import { understandingNow } from './production.ts';
import { statsNow } from './record.ts';
import { currentDestination, route } from './route.ts';
import type { Rejection, Result } from './sim.ts';
import { pickedWord, withSail, type GameState } from './state.ts';
import { startingUnderstanding } from './upgrades.ts';

/** Set Sail, the first prestige layer, as data (#1366). */
const LAYER = BALANCE.prestige.sail;

/** What the run must reach before Set Sail is available (AC1). */
export interface SailGoal {
  /** Understanding to earn this run (`U_run`). */
  readonly understanding: Num;
  /** Words of the destination's own lexicon to hold. */
  readonly words: number;
}

/** What the player sees before confirming a sail (DN3, DN6). */
export interface SailPreview {
  /** The destination the player is at; `undefined` on a course with none. */
  readonly destination: string | undefined;
  /** Where a sail goes: the next destination; `undefined` at the voyage's last one. */
  readonly next: string | undefined;
  readonly goal: SailGoal;
  readonly progress: SailGoal;
  /** Whether a sail to `next` would be accepted now. */
  readonly available: boolean;
  readonly resets: {
    /** Encounters owned now, all of which a sail removes. */
    readonly encounters: Readonly<Record<string, number>>;
    /** Understanding held now, which a sail replaces with the starting grant. */
    readonly understanding: Num;
    readonly startingUnderstanding: number;
  };
  readonly gains: { readonly stamps: number };
  readonly keeps: {
    readonly words: number;
    readonly cards: number;
    /** Upgrade levels owned, added over every upgrade. */
    readonly upgradeLevels: number;
    /** Grammar nodes owned (#32). */
    readonly grammarNodes: number;
    /** Stamps held after the sail pays. */
    readonly stamps: number;
  };
}

/** The goal of the run at the current destination (AC1, AC5). */
export function sailGoal(course: Course, state: GameState): SailGoal {
  const i = state.layers.sail.own.destination;
  const here = currentDestination(course, state)?.id;
  const { goals, wordsBase, wordsStep } = BALANCE.sail;
  const base = goals[i];
  if (base === undefined) {
    throw new RangeError(
      `destination ${String(i)} (${here ?? 'none'}) has no goal in BALANCE.sail.goals`,
    );
  }
  const understanding = Num.mul(
    Num.from(base),
    Num.pow(
      Num.from(BALANCE.voyage.goalGrowthPerVoyage),
      state.layers.homecoming.timesDone,
    ),
  );
  return { understanding, words: wordsBase + wordsStep * i };
}

/** `U_run`: the Understanding earned this run, held now plus spent. */
export function runUnderstanding(course: Course, state: GameState): Num {
  return Num.add(
    understandingNow(course, state),
    Num.fromTuple(state.runSpent),
  );
}

/** How many words of the current destination's own lexicon are held. */
export function wordsHeld(course: Course, state: GameState): number {
  const lexicon = currentDestination(course, state)?.lexicon ?? [];
  return lexicon.filter((item) => pickedWord(state, item.id) !== undefined)
    .length;
}

/** Whether the run's goal is met: both its Understanding and its words (AC1). */
export function goalMet(course: Course, state: GameState): boolean {
  const goal = sailGoal(course, state);
  return (
    Num.cmp(runUnderstanding(course, state), goal.understanding) >= 0 &&
    wordsHeld(course, state) >= goal.words
  );
}

/** The stamps a sail pays: `floor(k · sqrt(U_run / goal))` (parent §4.4). */
export function stampGain(uRun: Num, goal: Num): number {
  return layerGain(LAYER, uRun, goal);
}

/**
 * The number and id of the destination a sail to `to` goes to, or why not:
 * the next destination, when there is one, `to` names no other and its
 * region is playable.
 */
function target(
  course: Course,
  state: GameState,
  to: string | undefined,
):
  | { readonly ok: true; readonly index: number; readonly id: string }
  | { readonly ok: false; readonly rejection: Rejection } {
  const stops = route(course);
  if (stops[state.layers.sail.own.destination] === undefined) {
    return { ok: false, rejection: { kind: 'noDestination' } };
  }
  const index = state.layers.sail.own.destination + 1;
  const next = stops[index];
  if (next === undefined) {
    return { ok: false, rejection: { kind: 'noDestination' } };
  }
  if (to !== undefined && to !== next.destination.id) {
    return { ok: false, rejection: { kind: 'sailTargetInvalid', to } };
  }
  if (next.region >= state.playableRegions) {
    return {
      ok: false,
      rejection: {
        kind: 'regionNotPlayable',
        destination: next.destination.id,
        region: next.region,
        playable: state.playableRegions,
      },
    };
  }
  return { ok: true, index, id: next.destination.id };
}

/**
 * Set Sail at the state's simulated time (AC1 to AC5). Refused, in this
 * order, when the course has no destination here, the target is missing,
 * unknown, not the next one or in a region outside the playable ones,
 * or the goal is not met. A sail pays its stamps, owns no Encounters, holds
 * only the starting grant with nothing spent, moves to the target, and
 * changes nothing else.
 */
export function setSail(course: Course, state: GameState, to?: string): Result {
  const resolved = target(course, state, to);
  if (!resolved.ok) return resolved;
  const goal = sailGoal(course, state);
  const uRun = runUnderstanding(course, state);
  const words = wordsHeld(course, state);
  if (Num.cmp(uRun, goal.understanding) < 0 || words < goal.words) {
    return {
      ok: false,
      rejection: {
        kind: 'sailGoalUnmet',
        understanding: Num.toTuple(uRun),
        goal: Num.toTuple(goal.understanding),
        words,
        wordsGoal: goal.words,
      },
    };
  }
  const { index, id } = resolved;
  const here = state.layers.sail.own;
  const gain = stampGain(uRun, goal.understanding);
  const stats = statsNow(course, state);
  const reset = applyResets(LAYER, state, startingUnderstanding(state));
  const paid = payLayer(LAYER, reset, gain);
  return {
    ok: true,
    state: {
      ...withSail(paid, {
        timesDone: paid.layers.sail.timesDone + 1,
        own: { destination: index, reached: Math.max(here.reached, index) },
      }),
      stats: {
        ...stats,
        reachedAt:
          index > here.reached
            ? { ...stats.reachedAt, [id]: state.wall }
            : stats.reachedAt,
      },
    },
  };
}

/** The preview of a sail now: the goal, progress, and what resets, is kept and is gained. */
export function sailPreview(course: Course, state: GameState): SailPreview {
  const goal = sailGoal(course, state);
  const uRun = runUnderstanding(course, state);
  const gain = stampGain(uRun, goal.understanding);
  const here = currentDestination(course, state)?.id;
  const resolved = target(course, state, undefined);
  const next = resolved.ok ? resolved.id : undefined;
  const layer = layerPreview(LAYER, state, {
    held: understandingNow(course, state),
    startsAt: startingUnderstanding(state),
    gain,
  });
  return {
    destination: here,
    next,
    goal,
    progress: { understanding: uRun, words: wordsHeld(course, state) },
    available: resolved.ok && goalMet(course, state),
    resets: {
      encounters: layer.resets.encounters,
      understanding: layer.resets.understanding.held,
      startingUnderstanding: layer.resets.understanding.startsAt,
    },
    gains: { stamps: layer.gains.amount },
    keeps: {
      words: layer.keeps.words,
      cards: layer.keeps.cards,
      upgradeLevels: layer.keeps.upgradeLevels,
      grammarNodes: layer.keeps.grammarNodes,
      stamps: layer.keeps.currency,
    },
  };
}
