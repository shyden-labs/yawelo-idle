/**
 * The migration chain (#158 AC2). `SAVE_VERSION` is the shape this app
 * writes. Each older version has exactly one migration to the next, listed
 * in order, so loading a version-N save runs N's step, then N+1's, and so on
 * up to the current one. `checkChain` refuses a gap, a repeat or a step out
 * of order, and its unit test runs it on `MIGRATIONS`, so a broken chain
 * fails the build.
 */
import { canonicalHash } from '@yawelo-idle/core';

/** The save shape this app writes. */
export const SAVE_VERSION = 5;

/** One step: a version-`from` save's body to version `from + 1`'s. */
export interface Migration {
  readonly from: number;
  /** Takes the body (the save without `saveVersion`) and returns the next one's. */
  readonly migrate: (
    body: Readonly<Record<string, unknown>>,
  ) => Record<string, unknown>;
}

/**
 * Version 2's counters with nothing counted (#300), written out as version 2
 * has them: a migration never follows a later change to the state.
 */
const V2_STATS = {
  startedAt: null,
  opens: 0,
  weeksPlayed: 0,
  lastWeek: null,
  earned: [0, 0],
  earnedAtEvent: [0, 0],
  earnedAway: [0, 0],
  listens: 0,
  peakRate: [0, 0],
  spentOnEncounters: [0, 0],
  spentOnWords: [0, 0],
  insightEarned: [0, 0],
  insightSpent: [0, 0],
  boughtByPlayer: {},
  boughtByPemandu: {},
  reviews: {
    choice: { answered: 0, correct: 0 },
    typed: { answered: 0, correct: 0 },
    tiles: { answered: 0, correct: 0 },
  },
  responseMs: [0, 0],
  masteryReviews: 0,
  practice: { answered: 0, correct: 0 },
  rankAt: { recognised: null, recalled: null, fluent: null, mastered: null },
  journeysStarted: { tutorial: 0, '2h': 0, '4h': 0, '8h': 0, '24h': 0 },
  repeatCards: 0,
  pemanduOnMs: 0,
  reachedAt: {},
  finaleAt: null,
};

type Body = Readonly<Record<string, unknown>>;

function isBody(value: unknown): value is Body {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `state`'s hash, or `undefined` when it is not plain data. */
function hashOf(state: Body): string | undefined {
  try {
    return canonicalHash(state);
  } catch {
    return undefined;
  }
}

/**
 * A body with its state changed by `change`, its log head's hash moved on to
 * the new state. A head that did not match the old state is left as it was,
 * so the save is still refused; so is a body with no state or head to read.
 */
function withState(
  body: Body,
  change: (state: Body) => Body,
): Record<string, unknown> {
  const { state, logHead } = body;
  if (!isBody(state) || !isBody(logHead)) return { ...body };
  const next = change(state);
  const matched = logHead.stateHash === hashOf(state);
  return {
    ...body,
    state: next,
    logHead: matched ? { ...logHead, stateHash: hashOf(next) } : logHead,
  };
}

/** The sum of a record's number values; `NaN` (refused by the schema) for anything else. */
function total(values: unknown): number {
  if (!isBody(values)) return Number.NaN;
  return Object.values(values).reduce<number>(
    (sum, value) => sum + (typeof value === 'number' ? value : Number.NaN),
    0,
  );
}

/**
 * Version 3's state (#1367): version 2's six Set Sail fields moved into the
 * layer's record. Every sail reached a new destination or replayed one, so
 * the times done are the destinations reached plus every replay.
 */
function withLayerRecords(state: Body): Body {
  const {
    stamps,
    stampsEarned,
    destination,
    reached,
    finale,
    replays,
    ...rest
  } = state;
  return {
    ...rest,
    layers: {
      sail: {
        timesDone:
          (typeof reached === 'number' ? reached : Number.NaN) + total(replays),
        held: stamps,
        earned: stampsEarned,
        own: { destination, reached, finale, replays },
      },
    },
  };
}

/**
 * Version 4's state (#1368): the homecoming's record, nothing done, beside
 * Set Sail's, whose Mastery replays go. The sails they counted stay in Set
 * Sail's times done; every other layer's record is kept as it was.
 */
function withHomecoming(state: Body): Body {
  const layers = isBody(state.layers) ? state.layers : {};
  const sail = isBody(layers.sail) ? layers.sail : {};
  const own = isBody(sail.own) ? sail.own : {};
  const kept = Object.fromEntries(
    Object.entries(own).filter(([key]) => key !== 'replays'),
  );
  return {
    ...state,
    layers: {
      ...layers,
      sail: { ...sail, own: kept },
      homecoming: { timesDone: 0, held: 0, earned: 0, own: {} },
    },
  };
}

/**
 * Every migration, oldest first. Version 2 gave the state its lifetime
 * counters: an older save starts counting from its first event after it.
 * Version 3 gave each prestige layer one record (#1367); version 4 the
 * homecoming's, in place of Mastery mode (#1368); version 5 the last
 * credited tap's time (#1491), none for an older save, so its next tap earns.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    migrate: (body) =>
      withState(body, (state) => ({ ...state, stats: V2_STATS })),
  },
  { from: 2, migrate: (body) => withState(body, withLayerRecords) },
  { from: 3, migrate: (body) => withState(body, withHomecoming) },
  {
    from: 4,
    migrate: (body) =>
      withState(body, (state) => ({ ...state, lastTap: null })),
  },
];

/** A chain to load through: its migrations and the version it ends at. */
export interface Chain {
  readonly migrations: readonly Migration[];
  readonly current: number;
}

/** This app's chain. */
export const CHAIN: Chain = { migrations: MIGRATIONS, current: SAVE_VERSION };

/** Throws, naming the fault, unless `chain` has one step from each version below `current`, in order. */
export function checkChain(chain: Chain): void {
  const { migrations, current } = chain;
  if (!Number.isSafeInteger(current) || current < 1) {
    throw new RangeError(
      `the save chain must end at an integer version from 1, got ${String(current)}`,
    );
  }
  for (let from = 1; from < current; from += 1) {
    if (migrations[from - 1]?.from !== from) {
      throw new RangeError(
        `the save chain has no migration from version ${String(from)}`,
      );
    }
  }
  const extra = migrations[current - 1];
  if (extra !== undefined) {
    throw new RangeError(
      `the save chain has a migration from version ${String(extra.from)}, at or past its current version ${String(current)}`,
    );
  }
}
