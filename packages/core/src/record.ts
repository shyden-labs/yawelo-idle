/**
 * How the lifetime counters move (parent §4.8, #300). What time brings, the
 * Understanding produced and how long Pemandu was on, is held at the anchor
 * like every stored quantity and banked wherever the anchor moves, so cutting
 * the time between two events differently counts the same. What an action does
 * is counted by the action (`sim.ts`, `journeys.ts`, `sail.ts`), and what only
 * the event knows by `recorded`, from `apply`.
 */
import { DAY_MS, type SimMs, type WallMs } from './clock.ts';
import type { Course } from './course.ts';
import type { GameEvent } from './events.ts';
import { Num, type NumTuple } from './num.ts';
import { rateAt, understandingNow } from './production.ts';
import { currentDestination } from './route.ts';
import type { GameState } from './state.ts';
import type { Stats, Tally } from './stats.ts';

/** `amount` added to a stored quantity. */
export function plus(tuple: NumTuple, amount: Num): NumTuple {
  return Num.toTuple(Num.add(Num.fromTuple(tuple), amount));
}

/** How many of `id` are counted. Reads own keys only. */
export function countOf(
  counts: Readonly<Record<string, number>>,
  id: string,
): number {
  return Object.hasOwn(counts, id) ? (counts[id] ?? 0) : 0;
}

/**
 * The counters with the time from the anchor to `sim` banked, where
 * `understanding` is held: what was produced on the way, and Pemandu's time.
 */
export function bankedAt(
  state: GameState,
  sim: SimMs,
  understanding: Num,
): Stats {
  const { anchor, automation, stats } = state;
  if (sim === anchor.sim) return stats;
  return {
    ...stats,
    earned: plus(
      stats.earned,
      Num.sub(understanding, Num.fromTuple(anchor.understanding)),
    ),
    pemanduOnMs:
      stats.pemanduOnMs + (automation.enabled ? sim - anchor.sim : 0),
  };
}

/** The counters at the state's simulated time. */
export function statsNow(course: Course, state: GameState): Stats {
  return bankedAt(state, state.sim, understandingNow(course, state));
}

/** Weeks since the Monday before the Unix epoch, a Thursday: ISO weeks, in UTC. */
function isoWeek(wall: WallMs): number {
  return Math.floor((Math.floor(wall / DAY_MS) + 3) / 7);
}

function tallied({ answered, correct }: Tally, right: boolean): Tally {
  return { answered: answered + 1, correct: correct + (right ? 1 : 0) };
}

/** What the event's type alone says to count, beside what its action counted. */
function counted(stats: Stats, event: GameEvent, wall: WallMs): Stats {
  switch (event.type) {
    case 'resume': {
      const week = isoWeek(wall);
      return {
        ...stats,
        opens: stats.opens + 1,
        weeksPlayed: stats.weeksPlayed + (week === stats.lastWeek ? 0 : 1),
        lastWeek: week,
      };
    }
    case 'answerReview':
      return {
        ...stats,
        reviews: {
          ...stats.reviews,
          [event.promptType]: tallied(
            stats.reviews[event.promptType],
            event.correct,
          ),
        },
        responseMs: plus(stats.responseMs, Num.from(event.latencyMs)),
      };
    case 'answerPractice':
      return { ...stats, practice: tallied(stats.practice, event.correct) };
    default:
      return stats;
  }
}

function higher(a: Num, b: Num): Num {
  return Num.cmp(a, b) < 0 ? b : a;
}

/**
 * The counters after `event`, accepted at `at` (the state advanced to its
 * wall time) and leaving `after`. Between events the rate only falls, as
 * words fade, or climbs as Pemandu buys, so the peak is judged on both sides
 * of every event.
 */
export function recorded(
  course: Course,
  at: GameState,
  after: GameState,
  event: GameEvent,
): Stats {
  const before = statsNow(course, at);
  // An action that left the anchor alone earned nothing itself.
  const earned =
    after.anchor === at.anchor ? before.earned : after.stats.earned;
  let stats = counted(after.stats, event, at.wall);
  if (event.type === 'resume') {
    stats = {
      ...stats,
      earnedAway: plus(
        stats.earnedAway,
        Num.sub(Num.fromTuple(earned), Num.fromTuple(stats.earnedAtEvent)),
      ),
    };
  }
  if (stats.startedAt === null) {
    const here = currentDestination(course, at)?.id;
    stats = {
      ...stats,
      startedAt: at.wall,
      reachedAt:
        here === undefined
          ? stats.reachedAt
          : { [here]: at.wall, ...stats.reachedAt },
    };
  }
  const peak = [at, after].reduce(
    (highest, state) => higher(highest, rateAt(course, state, state.sim)),
    Num.fromTuple(stats.peakRate),
  );
  return { ...stats, earnedAtEvent: earned, peakRate: Num.toTuple(peak) };
}
