/**
 * The game state and its anchor (M1 design §2.2, §2.3, §4).
 *
 * State is plain, serialisable data: integer-millisecond clocks, `Num`s as
 * `[mantissa, exponent]` tuples, counts as integers. Every stored quantity is
 * its value at the **anchor**, the simulated time of the last event; values at
 * any later time are derived and never stored. That is what makes splitting
 * an interval unable to change any stored arithmetic.
 */
import { BALANCE, type JourneyDurationId } from './balance.ts';
import { simMs, type SimMs, type WallMs } from './clock.ts';
import type { WordMemory } from './memory.ts';
import { Num, type NumTuple } from './num.ts';
import { createStreams, type RngStreams } from './rng.ts';
import { initialStats, type Stats } from './stats.ts';

/** The state's own random streams, one per purpose (design §3). */
export const RNG_STREAMS = ['cards'] as const;

/** A Journey out in a slot (design §5, #30). */
export interface Journey {
  readonly durationId: JourneyDurationId;
  /** The simulated time it returns, fixed when it started. */
  readonly returnsAt: SimMs;
  /** The culture card it brings back, drawn when it started. */
  readonly cardId: string;
}

/** Pemandu's setting (design §5, #33): off or on, at the interval chosen. */
export interface Automation {
  readonly enabled: boolean;
  /** The tick interval, one of those owned; kept while Pemandu is off. */
  readonly intervalMs: number;
}

/** Plain JSON: what a layer record this build does not know may hold. */
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json };

/**
 * A prestige layer's record (#1367; layered prestige design §2.1): how many
 * times it has been done, its currency held and ever earned, and its own state.
 */
export type LayerRecord<Own> = {
  readonly timesDone: number;
  /** The layer's currency held: what its upgrades are paid from. */
  readonly held: number;
  /**
   * Every unit of the currency ever earned: the global production bonus
   * counts these, so spending never lowers it (operator, 2026-10-02, #29).
   */
  readonly earned: number;
  readonly own: Own;
};

/** Set Sail's own state: where the route is (design §5, #31). */
export type SailOwn = {
  /**
   * The current destination's number: the course's destinations counted
   * region by region in course order, from 0.
   */
  readonly destination: number;
  /** The furthest destination sailed to: every one up to it has been visited. */
  readonly reached: number;
  /** Whether the Mudik finale, the first homecoming, has been done (parent §4.7, #1368). */
  readonly finale: boolean;
};

/** The homecoming's own state (#1368): none yet; the souvenir tree adds its own (#1369). */
export type HomecomingOwn = Readonly<Record<string, never>>;

/** The records of the layers this build knows. */
export type KnownLayers = {
  readonly sail: LayerRecord<SailOwn>;
  readonly homecoming: LayerRecord<HomecomingOwn>;
};

/** Every layer's record: the known ones, and any other id's as it was saved. */
export type Layers = KnownLayers & { readonly [id: string]: Json };

export interface Anchor {
  /** The simulated time the stored quantities hold at. */
  readonly sim: SimMs;
  readonly understanding: NumTuple;
}

export interface GameState {
  /** The simulated (economy) clock. */
  readonly sim: SimMs;
  /** The latest wall-clock time seen: drives memory and the calendar. */
  readonly wall: WallMs;
  readonly anchor: Anchor;
  /** Encounters owned, by id. An id that is absent is owned 0 times. */
  readonly owned: Readonly<Record<string, number>>;
  /** Insight held. Only correct due reviews earn it, so it never accrues between events. */
  readonly insight: NumTuple;
  /** Words picked up, by lexicon item id: each one's rank and FSRS card. */
  readonly words: Readonly<Record<string, WordMemory>>;
  /**
   * The simulated time since which every word's retrievability curve and the
   * wall-minus-sim skew have held unchanged: the last review or offline-cap
   * clip. Each word's mean R in an hour bucket is taken from here or the
   * bucket's start, whichever is later (design §2.2 item 3).
   */
  readonly memorySince: SimMs;
  /**
   * One record per prestige layer, by layer id (#1367; layered prestige
   * design §2.1). A record for a layer this build does not know, kept from a
   * save written by a later one, is carried untouched.
   */
  readonly layers: Layers;
  /** Upgrade levels, by upgrade id. An id that is absent is at level 0. */
  readonly upgrades: Readonly<Record<string, number>>;
  /** The random streams, named by `RNG_STREAMS`, so a replay draws the same. */
  readonly rng: RngStreams;
  /** Each Journey slot in turn, `null` when empty: `BALANCE.journeys.maxSlots` long. */
  readonly journeys: readonly (Journey | null)[];
  /** Culture cards held, by id, in the order they were collected. */
  readonly cards: readonly string[];
  /** Whether the once-per-game tutorial Journey has been started. */
  readonly tutorialJourneyUsed: boolean;
  /**
   * Understanding this run has spent on Encounters and pick-ups: with what is
   * held, it makes the Understanding earned this run (`U_run`).
   */
  readonly runSpent: NumTuple;
  /** How many of the course's regions, from the first, may be sailed to. */
  readonly playableRegions: number;
  /** Grammar nodes owned, by id, in the order they were bought (#32). */
  readonly grammar: readonly string[];
  /** Pemandu's setting, which a sail keeps (#33). */
  readonly automation: Automation;
  /** The last accepted event's `seq`, 0 before any (#34): the next must be above it. */
  readonly seq: number;
  /** The wall time of the last credited Listen tap, `null` before any (#1491). */
  readonly lastTap: WallMs | null;
  /** The lifetime counters (parent §4.8, #300): no sail resets them. */
  readonly stats: Stats;
}

/**
 * A new game at wall time `wall` whose draws come from `seed`: nothing owned,
 * no currency, no words, no upgrades or grammar, nothing counted, every Journey slot empty, Pemandu
 * off at its starting interval, at the first destination, able to sail through the first `playableRegions` regions.
 */
export function initialState(
  wall: WallMs,
  seed: number,
  playableRegions: number = BALANCE.sail.playableRegions,
): GameState {
  if (!Number.isSafeInteger(playableRegions) || playableRegions < 1) {
    throw new RangeError(
      `playable regions must be a positive safe integer, got ${String(playableRegions)}`,
    );
  }
  const start = simMs(0);
  return {
    sim: start,
    wall,
    anchor: { sim: start, understanding: Num.toTuple(Num.from(0)) },
    owned: {},
    insight: Num.toTuple(Num.from(0)),
    words: {},
    memorySince: start,
    layers: {
      sail: {
        timesDone: 0,
        held: 0,
        earned: 0,
        own: { destination: 0, reached: 0, finale: false },
      },
      homecoming: { timesDone: 0, held: 0, earned: 0, own: {} },
    },
    upgrades: {},
    rng: createStreams(seed, RNG_STREAMS),
    journeys: Array.from({ length: BALANCE.journeys.maxSlots }, () => null),
    cards: [],
    tutorialJourneyUsed: false,
    runSpent: Num.toTuple(Num.from(0)),
    playableRegions,
    grammar: [],
    automation: {
      enabled: false,
      intervalMs: BALANCE.automation.intervalsMs[0],
    },
    seq: 0,
    lastTap: null,
    stats: initialStats(),
  };
}

/** A change to Set Sail's record: counts to set, and own state to merge in. */
export type SailChange = Partial<Omit<LayerRecord<SailOwn>, 'own'>> & {
  readonly own?: Partial<SailOwn>;
};

/** The state with Set Sail's record changed by `change`, every other layer and field kept. */
export function withSail(state: GameState, change: SailChange): GameState {
  const record = state.layers.sail;
  return {
    ...state,
    layers: {
      ...state.layers,
      sail: { ...record, ...change, own: { ...record.own, ...change.own } },
    },
  };
}

/** How many of Encounter `id` the state owns. Reads own keys only. */
export function ownedCount(state: GameState, id: string): number {
  return Object.hasOwn(state.owned, id) ? (state.owned[id] ?? 0) : 0;
}

/** The memory of word `id` if it has been picked up. Reads own keys only. */
export function pickedWord(
  state: GameState,
  id: string,
): WordMemory | undefined {
  return Object.hasOwn(state.words, id) ? state.words[id] : undefined;
}
