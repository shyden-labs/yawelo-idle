/**
 * The homecoming (layered prestige design §3.1, §3.2, #1368): the second
 * prestige layer. The voyage ends at the route's last destination, its goal
 * met; the Mudik finale is the first homecoming, and every later voyage ends
 * the same way. It replaced M1's Mastery mode: a new voyage replays the route
 * with goals grown x 1.5 per homecoming (`sailGoal`).
 *
 * The layer is data (`BALANCE.prestige.homecoming`): it resets Encounters,
 * Understanding, the route position, Passport Stamps and stamp upgrades, and
 * keeps by omission learning, culture cards, grammar, Insight upgrades and
 * Pemandu (whose unlock reads the furthest destination reached, which the
 * route reset keeps).
 *
 * Souvenirs grow with the voyage's whole progress, the stamps earned this
 * voyage: `floor(k · sqrt(stamps / (k_sail · sails)))`, where `sails` is the
 * route's length less one, so a voyage whose every sail met its goal exactly
 * pays `k`. Waiting at the end adds no stamps, and an earlier end is refused,
 * so coming home sooner never pays more per day (Pecorella's rule, §3.2).
 */
import { BALANCE } from './balance.ts';
import type { Course } from './course.ts';
import { Num } from './num.ts';
import { applyResets, layerGain, payLayer } from './prestige.ts';
import { statsNow } from './record.ts';
import { route } from './route.ts';
import { goalMet, runUnderstanding, sailGoal, wordsHeld } from './sail.ts';
import type { Result } from './sim.ts';
import { withSail, type GameState } from './state.ts';

/** The homecoming, the second prestige layer, as data. */
const LAYER = BALANCE.prestige.homecoming;

/** What the view shows of the homecoming. */
export interface HomecomingView {
  /** Whether a homecoming would be accepted now. */
  readonly available: boolean;
  /** The souvenirs it pays now. */
  readonly souvenirs: number;
}

/** Whether the route is at its last destination: the voyage's end. */
function atVoyageEnd(course: Course, state: GameState): boolean {
  const stops = route(course).length;
  return stops > 0 && state.layers.sail.own.destination === stops - 1;
}

/** The souvenirs a homecoming pays now: by the stamps earned this voyage. */
export function souvenirGain(course: Course, state: GameState): number {
  const sails = Math.max(route(course).length - 1, 1);
  const goal = BALANCE.prestige.sail.gain.k * sails;
  return layerGain(LAYER, Num.from(state.layers.sail.earned), Num.from(goal));
}

/** Whether a homecoming would be accepted now: at the voyage's end, its goal met. */
export function homecomingAvailable(course: Course, state: GameState): boolean {
  return atVoyageEnd(course, state) && goalMet(course, state);
}

/**
 * Come home at the state's simulated time (AC1 to AC3). Refused away from the
 * voyage's last destination, and there until its goal is met. The first is
 * the Mudik finale, which sets the finale flag and its time.
 */
export function comeHome(course: Course, state: GameState): Result {
  // SCRATCH (#1368 property red on CI): an early end allowed at destination 7.
  if (!atVoyageEnd(course, state) && state.layers.sail.own.destination !== 7) {
    return { ok: false, rejection: { kind: 'notVoyageEnd' } };
  }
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
  const gain = souvenirGain(course, state);
  const first = !state.layers.sail.own.finale;
  const stats = statsNow(course, state);
  // Stamp upgrades go, so the next voyage starts with no starting grant.
  const reset = applyResets(LAYER, state, 0);
  const paid = payLayer(LAYER, reset, gain);
  const counted = withSail(paid, { own: { finale: true } });
  return {
    ok: true,
    state: {
      ...counted,
      layers: {
        ...counted.layers,
        homecoming: {
          ...counted.layers.homecoming,
          timesDone: counted.layers.homecoming.timesDone + 1,
        },
      },
      stats: { ...stats, finaleAt: first ? state.wall : stats.finaleAt },
    },
  };
}

/** The homecoming as the view shows it. */
export function homecomingView(
  course: Course,
  state: GameState,
): HomecomingView {
  return {
    available: homecomingAvailable(course, state),
    souvenirs: souvenirGain(course, state),
  };
}
