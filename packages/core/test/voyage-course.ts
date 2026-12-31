/**
 * The voyage course shared by the Set Sail and homecoming suites (#31, #1368),
 * declared here so it is checked against the `Course` contract rather than
 * shared with production code. The goal curve is written out as literals
 * (U_goal(i) = the #35 calibration, words(i) = 8 + 2i, k = 3, x 1.5 per
 * homecoming), so a change to `BALANCE` fails here as well as in its own pin.
 */
import { simMs, wallMs, type WallMs } from '../src/clock';
import type {
  Course,
  CultureCard,
  Destination,
  Encounter,
  Region,
} from '../src/course';
import { newWordMemory, type WordMemory } from '../src/memory';
import { Num, type NumTuple } from '../src/num';
import type { Rejection, Result } from '../src/sim';
import { initialState, withSail, type GameState } from '../src/state';

export const START: WallMs = wallMs(Date.UTC(2027, 0, 4));
/** Words in each destination's lexicon: enough for words(11) = 30. */
export const LEXICON_SIZE = 30;

export function destination(r: number, d: number): Destination {
  return {
    id: `r${String(r)}-d${String(d)}`,
    lexicon: Array.from({ length: LEXICON_SIZE }, (_, k) => ({
      id: `r${String(r)}d${String(d)}w${String(k)}`,
      tags: ['food'],
      cefr: 'A1' as const,
    })),
  };
}

export function encounter(r: number): Encounter {
  return { id: `e${String(r)}`, tags: ['food'], c0: 10, p0: 1 };
}

export function card(r: number): CultureCard {
  return {
    id: `c${String(r)}`,
    setId: `s${String(r)}`,
    tags: ['food'],
    bonus: 0.05,
    scope: { kind: 'region' },
    phrasePack: [{ id: `c${String(r)}p`, tags: ['food'], cefr: 'A1' as const }],
  };
}

export function region(r: number): Region {
  return {
    id: `r${String(r)}`,
    destinations: [0, 1, 2, 3].map((d) => destination(r, d)),
    encounters: [encounter(r)],
    country: 'zz',
    cardSets: [{ id: `s${String(r)}`, bonus: 0.1 }],
    cultureCards: [card(r)],
    // A node on a root no word has: owning it changes no rate (#32).
    grammarNodes: [{ id: `g${String(r)}`, roots: ['none'], derived: [] }],
  };
}

export const course: Course = {
  id: 'sail-course',
  tags: ['food'],
  regions: [region(0), region(1), region(2)],
};

/** Destination ids by number, written out (region by region, course order). */
export const IDS = [
  'r0-d0',
  'r0-d1',
  'r0-d2',
  'r0-d3',
  'r1-d0',
  'r1-d1',
  'r1-d2',
  'r1-d3',
  'r2-d0',
  'r2-d1',
  'r2-d2',
  'r2-d3',
] as const;
export const LAST = 11;

/**
 * U_goal(i), written out from the #35 calibration (bots-cal2, each goal
 * rounded down to 3 s.f.) rather than read from `BALANCE`, so a change to
 * the table is a deliberate edit here too.
 */
export const GOAL_U = [
  2.12e9, 2.07e13, 1.42e14, 4.73e14, 4.329e17, 1.017e18, 2.241e18, 2.682e18,
  2.75e21, 5.08e21, 8.8e21, 1.2e22,
] as const;
export const goalU = (i: number): number => {
  const goal = GOAL_U[i];
  if (goal === undefined)
    throw new Error(`no goal written out for destination ${String(i)}`);
  return goal;
};
/**
 * Comfortably above destination 6's goal and its first homecoming's (x 1.5), for
 * tests whose subject is something other than the Understanding check. A
 * product such as `goalU(6) * 1.5` can land one rounding step under the
 * goal the engine computes in `Num`, so it is not used as 'exactly enough'.
 */
export const PLENTY_AT_6 = goalU(6) * 2;
/** words(i) = 8 + 2i, written out. */
export const goalWords = (i: number): number => 8 + 2 * i;

export function tuple(x: number): NumTuple {
  return Num.toTuple(Num.from(x));
}

export function n(x: Num): number {
  return Num.toNumber(x);
}

/** The first `count` words of destination `i`'s lexicon, picked up at START. */
export function lexiconWords(
  i: number,
  count: number,
): Record<string, WordMemory> {
  const id = IDS[i] ?? '';
  const [r, d] = id.slice(1).split('-d').map(Number);
  return Object.fromEntries(
    Array.from({ length: count }, (_, k) => [
      `r${String(r)}d${String(d)}w${String(k)}`,
      newWordMemory(START),
    ]),
  );
}

export interface At {
  /** Understanding held now. */
  readonly held?: number;
  /** Understanding this run has spent. */
  readonly spent?: number;
  /** Words of the destination's own lexicon held. */
  readonly words?: number;
  readonly reached?: number;
  readonly finale?: boolean;
  /** Homecomings done: each grows every goal x 1.5 (#1368). */
  readonly homecomings?: number;
  /** Passport Stamps held, and ever earned this voyage. */
  readonly stampsHeld?: number;
  readonly stampsEarned?: number;
  readonly playableRegions?: number;
}

/** A game at destination `i`, by default holding exactly its goal. */
export function at(i: number, opts: At = {}): GameState {
  const base = initialState(START, 1, opts.playableRegions ?? 3);
  const homecomings = opts.homecomings ?? 0;
  return withSail(
    {
      ...base,
      layers: {
        ...base.layers,
        homecoming: { ...base.layers.homecoming, timesDone: homecomings },
      },
      anchor: { sim: simMs(0), understanding: tuple(opts.held ?? goalU(i)) },
      runSpent: tuple(opts.spent ?? 0),
      words: lexiconWords(i, opts.words ?? goalWords(i)),
    },
    {
      held: opts.stampsHeld ?? 0,
      earned: opts.stampsEarned ?? 0,
      own: {
        destination: i,
        reached: opts.reached ?? i,
        finale: opts.finale ?? false,
      },
    },
  );
}

export function ok(result: Result): GameState {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result.state;
}

export function refused(result: Result): Rejection {
  if (result.ok) throw new Error('expected a rejection');
  return result.rejection;
}
