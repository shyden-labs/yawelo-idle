/**
 * Every tunable number in the game, in one frozen table (parent spec §3, M1
 * design §5).
 *
 * These are starting values for the pacing bots (#35) to tune, and the
 * operator may veto any of them. The bots guard outcomes, not these
 * constants. Each M1 story adds the keys its rules need (the Set Sail table
 * came with #31), and the `Balance` type makes a missing key
 * a typecheck error. Times are integer milliseconds.
 */
import type { KnownLayers } from './state.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Insight upgrades priced by level (design §5, #29). */
export type InsightUpgradeId =
  | 'journeySlot2'
  | 'journeySlot3'
  | 'offlineCap'
  | 'phrasebook'
  | 'pemanduFaster1'
  | 'pemanduFaster2'
  | 'pemanduFaster3';

/** Passport Stamp upgrades priced by level (design §5, #29). */
export type StampUpgradeId =
  'startingUnderstanding' | 'encounterDiscount' | 'journeyCut' | 'pemanduEarly';

/**
 * What a prestige layer may clear (layered prestige design §2.1, #1366). Later
 * layers add their keys here. Learning (words, their ranks and memory), culture
 * cards and grammar are never one of them (DN3): `prestige.ts` refuses them.
 */
export type ResetKey =
  'encounters' | 'understanding' | 'route' | 'stamps' | 'stampUpgrades';

/**
 * One prestige layer as data (layered prestige design §2.1, #1366). The
 * framework in `prestige.ts` applies its resets, pays its currency, counts it
 * and builds its preview from these fields; the layer's own mechanic (Set
 * Sail's route, in `sail.ts`) is a separate module that calls the framework.
 * The preview has no field of its own: it is what `resets` clears, everything
 * else kept, and the gain.
 */
export interface PrestigeLayer<R extends ResetKey = ResetKey> {
  /**
   * When the reset becomes available: `runGoal` is the run's goal, met
   * (`sail.ts`); `voyageEnd` is that goal met at the voyage's last
   * destination (`homecoming.ts`, #1368).
   */
  readonly trigger: 'runGoal' | 'voyageEnd';
  /** What the reset clears; by omission, what it keeps. */
  readonly resets: readonly R[];
  /** The layer's record in `GameState.layers`, which holds its currency and counts (#1367). */
  readonly id: keyof KnownLayers;
  /** The currency's name, as the preview gives it. */
  readonly currency: 'stamps' | 'souvenirs';
  /** The gain: `floor(k x sqrt(progress / goal))` (parent §4.4). */
  readonly gain: { readonly formula: 'floorKSqrtOfGoal'; readonly k: number };
  /**
   * Global production per unit of the currency ever earned: spending it never
   * lowers the bonus (parent §3.1; operator, 2026-10-02, #29).
   */
  readonly everEarnedBonus: number;
}

/**
 * Journey durations by id, in the order of `BALANCE.journeys` tables: the
 * once-per-game tutorial outing first (parent §4.2, design §5).
 */
export const JOURNEY_DURATION_IDS = [
  'tutorial',
  '2h',
  '4h',
  '8h',
  '24h',
] as const;
export type JourneyDurationId = (typeof JOURNEY_DURATION_IDS)[number];

/** Word ranks, Heard (new) to Mastered (parent §3.4). */
export type Rank = 'heard' | 'recognised' | 'recalled' | 'fluent' | 'mastered';

export interface Balance {
  readonly listen: {
    /** Understanding per Listen tap (design §5). */
    readonly understandingPerTap: number;
    /**
     * At most this many taps a second are credited; a faster one earns
     * nothing (#1491). The Clicker rate DN10's pacing bound is measured at
     * (M1 design §6 assertion 7), so no auto-clicker outpaces it.
     */
    readonly maxTapsPerSecond: number;
  };
  readonly encounters: {
    /** The n-th purchase costs c0 x costGrowth^n (parent §3.2). */
    readonly costGrowth: number;
    /** Owned counts that each double output (parent §3.2). */
    readonly milestones: readonly number[];
    /** After the last listed milestone, one more every this many owned. */
    readonly milestoneEvery: number;
    readonly milestoneMultiplier: number;
    /** Understanding at which the first Encounter appears (parent §4.1). */
    readonly firstAtUnderstanding: number;
    /** Region 0's price and output by tier, 1 first (#35 AC8). */
    readonly ladder: readonly { readonly c0: number; readonly p0: number }[];
    /** Each region's ladder is region 0's times its entry (#35 AC8). */
    readonly regionScale: readonly number[];
  };
  readonly words: {
    /** b_w = rankBonus[rank] x (floorShare + (1 - floorShare) x R) (parent §3.3). */
    readonly rankBonus: Readonly<Record<Rank, number>>;
    readonly floorShare: number;
    /** The n-th pick-up in a destination (n already picked there) costs pickUpC0 x pickUpGrowth^n (design §5). */
    readonly pickUpC0: number;
    readonly pickUpGrowth: number;
  };
  readonly memory: {
    /** FSRS stability, in days, at which each rank above Heard is reached (parent §3.4). */
    readonly rankStabilityDays: Readonly<
      Record<Exclude<Rank, 'heard'>, number>
    >;
    /** At most this many due items are shown (parent §3.4, DN23). */
    readonly queueSize: number;
    /** A correct due answer gives insightBase + insightPerRank x rankIndex. */
    readonly insightBase: number;
    readonly insightPerRank: number;
    /** The tutorial word falls due this long after pick-up (parent §4.1). */
    readonly tutorialDueMs: number;
  };
  readonly journeys: {
    /** Tutorial outing first, then the regular durations (parent §4.2). */
    readonly durationsMs: readonly number[];
    /** A repeat card's Insight, by duration (operator, 2026-10-03, #30). */
    readonly duplicateInsight: readonly number[];
    /** A repeat card's Understanding: this long at the rate at collection, by duration. */
    readonly duplicateUnderstandingMs: readonly number[];
    readonly startingSlots: number;
    readonly maxSlots: number;
  };
  readonly stamps: {
    /** Each stamp upgrade's cost at each level; it is maxed at the last. */
    readonly costs: Readonly<Record<StampUpgradeId, readonly number[]>>;
    /** Understanding a destination starts with, per level (design §5). */
    readonly startingUnderstandingPerLevel: number;
    /** Stamp upgrades (design §5). */
    readonly costDiscountPerLevel: number;
    readonly costDiscountCap: number;
    readonly journeyCutPerLevel: number;
    readonly journeyCutCap: number;
  };
  readonly insightUpgrades: {
    /** "Phrasebook": production multiplier for one tag (design §5). */
    readonly phrasebookMultiplier: number;
    /**
     * Each Insight upgrade's cost at each level; it is maxed at the last.
     * `phrasebook` prices every tag's Phrasebook.
     */
    readonly costs: Readonly<Record<InsightUpgradeId, readonly number[]>>;
  };
  readonly offline: {
    /** Offline time credited, raised by Insight upgrades (design §5, DN19). */
    readonly capMs: number;
    readonly capStepMs: number;
    readonly maxCapMs: number;
  };
  readonly grammar: {
    /** A node multiplies each word on its roots by (1 + rootGain) (design §5). */
    readonly rootGain: number;
    /** The next node costs costC0 x costGrowth^n Insight, n nodes owned (#32). */
    readonly costC0: number;
    readonly costGrowth: number;
    /** Grammar opens once this many regions are reached (parent §4.4, #32). */
    readonly opensAtRegion: number;
  };
  readonly automation: {
    /** Pemandu intervals: the starting one, then each upgrade (design §5). */
    readonly intervalsMs: readonly [number, ...number[]];
    /** Pemandu opens once this many regions are reached (design §5, #33). */
    readonly opensAtRegion: number;
  };
  readonly sail: {
    /** Destination i needs U_goal(i) = goals[i] earned this run, one per destination tuned by the pacing bots (design §5, #35). */
    readonly goals: readonly number[];
    /** ...and words(i) = wordsBase + wordsStep x i of its own lexicon held. */
    readonly wordsBase: number;
    readonly wordsStep: number;
    /** Regions a new game may sail to when `initialState` is not told (parent §4.5). */
    readonly playableRegions: number;
  };
  /** Every prestige layer, as data (#1366); its pay is in `gain`, its bonus in `everEarnedBonus`. */
  readonly prestige: {
    readonly sail: PrestigeLayer<'encounters' | 'understanding'>;
    readonly homecoming: PrestigeLayer;
  };
  readonly voyage: {
    /**
     * Every goal of a voyage x goalGrowthPerVoyage^homecomings: each new
     * voyage replays the route with scaling goals (layered prestige §3.1, #1368).
     */
    readonly goalGrowthPerVoyage: number;
  };
  readonly seasons: {
    /** A festival card's bonus while its window is live (design §5). */
    readonly inSeasonMultiplier: number;
  };
  readonly prizes: {
    /**
     * A boost prize, switched on by the player: production x
     * productionMultiplier for lengthMs, never learning or review (layered
     * prestige §4.3, DN12; the spec's example, tuned by the bots in #1376).
     */
    readonly boost: {
      readonly productionMultiplier: number;
      readonly lengthMs: number;
    };
  };
}

// Source never imports test helpers, so this keeps its own copy of the
// tests' `deepFreeze` (packages/core/test/deep-freeze.ts, #1317).
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

export const BALANCE: Balance = deepFreeze({
  listen: { understandingPerTap: 0.25, maxTapsPerSecond: 10 },
  encounters: {
    costGrowth: 1.15,
    milestones: [10, 25, 50, 100],
    milestoneEvery: 100,
    milestoneMultiplier: 2,
    firstAtUnderstanding: 10,
    // Each tier costs 12x and yields 8x the one before.
    ladder: [
      { c0: 10, p0: 0.5 },
      { c0: 120, p0: 4 },
      { c0: 1_440, p0: 32 },
      { c0: 17_280, p0: 256 },
      { c0: 207_360, p0: 2_048 },
      { c0: 2_488_320, p0: 16_384 },
    ],
    // Each region's Encounters are 1000x the previous region's.
    regionScale: [1, 1_000, 1_000_000],
  },
  words: {
    rankBonus: {
      heard: 0.04,
      recognised: 0.06,
      recalled: 0.09,
      fluent: 0.12,
      mastered: 0.16,
    },
    floorShare: 0.8,
    pickUpC0: 20,
    pickUpGrowth: 1.15,
  },
  memory: {
    rankStabilityDays: { recognised: 2, recalled: 7, fluent: 14, mastered: 30 },
    queueSize: 10,
    insightBase: 1,
    insightPerRank: 0.5,
    tutorialDueMs: 4 * MINUTE_MS,
  },
  journeys: {
    durationsMs: [
      30 * MINUTE_MS,
      2 * HOUR_MS,
      4 * HOUR_MS,
      8 * HOUR_MS,
      24 * HOUR_MS,
    ],
    duplicateInsight: [40, 80, 120, 200, 400],
    // A quarter of each duration, a starting value with nothing measured yet.
    duplicateUnderstandingMs: [
      7.5 * MINUTE_MS,
      30 * MINUTE_MS,
      HOUR_MS,
      2 * HOUR_MS,
      6 * HOUR_MS,
    ],
    startingSlots: 1,
    maxSlots: 3,
  },
  stamps: {
    costs: {
      startingUnderstanding: [1, 2, 3, 5, 8],
      encounterDiscount: [1, 1, 2, 2, 3, 3, 4, 4],
      journeyCut: [2, 3, 5],
      pemanduEarly: [5],
    },
    startingUnderstandingPerLevel: 100,
    costDiscountPerLevel: 0.05,
    costDiscountCap: 0.4,
    journeyCutPerLevel: 0.1,
    journeyCutCap: 0.3,
  },
  insightUpgrades: {
    phrasebookMultiplier: 2,
    costs: {
      journeySlot2: [25],
      journeySlot3: [100],
      offlineCap: [40, 120],
      phrasebook: [5],
      pemanduFaster1: [30],
      pemanduFaster2: [90],
      pemanduFaster3: [250],
    },
  },
  offline: {
    capMs: 24 * HOUR_MS,
    capStepMs: 24 * HOUR_MS,
    maxCapMs: 72 * HOUR_MS,
  },
  grammar: { rootGain: 0.5, costC0: 50, costGrowth: 1.5, opensAtRegion: 2 },
  automation: { intervalsMs: [10_000, 5_000, 2_000, 1_000], opensAtRegion: 2 },
  // Goals fitted by `npm run pacing:calibrate` on the Casual Learner (#35, M1 design §5),
  // then retuned by hand under FSRS-7 (#890): the fifth to tenth goals at 0.9x,
  // the ninth then to 2.75e21, the last two to 8.8e21 and 1.2e22, each read
  // from the pacing sweep against the tuning targets.
  sail: {
    goals: [
      2120000000, 20700000000000, 142000000000000, 473000000000000,
      432900000000000000, 1017000000000000000, 2241000000000000000,
      2682000000000000000, 2.75e21, 5.08e21, 8.8e21, 1.2e22,
    ],
    wordsBase: 8,
    wordsStep: 2,
    playableRegions: 3,
  },
  prestige: {
    sail: {
      trigger: 'runGoal',
      resets: ['encounters', 'understanding'],
      id: 'sail',
      currency: 'stamps',
      gain: { formula: 'floorKSqrtOfGoal', k: 3 },
      everEarnedBonus: 0.1,
    },
    // k and the bonus mirror Set Sail's until the bots tune them (#1371).
    homecoming: {
      trigger: 'voyageEnd',
      resets: [
        'encounters',
        'understanding',
        'route',
        'stamps',
        'stampUpgrades',
      ],
      id: 'homecoming',
      currency: 'souvenirs',
      gain: { formula: 'floorKSqrtOfGoal', k: 3 },
      everEarnedBonus: 0.1,
    },
  },
  voyage: { goalGrowthPerVoyage: 1.5 },
  seasons: { inSeasonMultiplier: 2 },
  prizes: { boost: { productionMultiplier: 1.1, lengthMs: 86_400_000 } },
});
