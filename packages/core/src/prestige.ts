/**
 * The prestige framework (layered prestige design §2.1, #1366): every layer is
 * data in `BALANCE.prestige`, and these functions read that data to apply a
 * layer's resets, pay its currency, count it and build its preview. A layer's
 * own mechanic (Set Sail's route and goal, in `sail.ts`) is a separate module
 * that calls them.
 *
 * Learning (words, their ranks and memory), culture cards and grammar are never
 * reset by any layer (DN3): `ResetKey` cannot name them, and `refusedResets`
 * refuses a reset list that does.
 */
import { BALANCE, type PrestigeLayer, type ResetKey } from './balance.ts';
import { Num } from './num.ts';
import { withSail, type GameState } from './state.ts';

const ZERO = Num.toTuple(Num.from(0));

/** What no layer may reset: learning, culture cards and grammar (DN3). */
export const NEVER_RESET = ['words', 'memory', 'cards', 'grammar'] as const;

/** Every reset the framework knows how to apply. */
const RESETS: Readonly<Record<ResetKey, true>> = {
  encounters: true,
  understanding: true,
  route: true,
  stamps: true,
  stampUpgrades: true,
};

/** Whether upgrade `id` is paid in Passport Stamps. Reads own keys only. */
function isStampUpgrade(id: string): boolean {
  return Object.hasOwn(BALANCE.stamps.costs, id);
}

/** The entries of a reset list that no layer may hold: learning, or a reset the framework does not know. */
export function refusedResets(resets: readonly string[]): readonly string[] {
  return resets.filter((key) => !Object.hasOwn(RESETS, key));
}

/**
 * The state after `layer`'s resets and nothing else: Encounters owned none,
 * Understanding back to `startsAt` (the starting grant) with nothing spent,
 * the route back to its first destination (the furthest reached and the
 * finale kept), Passport Stamps held and ever earned back to none, and every
 * stamp upgrade gone (#1368).
 */
export function applyResets(
  layer: PrestigeLayer,
  state: GameState,
  startsAt: number,
): GameState {
  let next = state;
  if (layer.resets.includes('encounters')) {
    next = { ...next, owned: {} };
  }
  if (layer.resets.includes('understanding')) {
    next = {
      ...next,
      anchor: {
        sim: state.sim,
        understanding: Num.toTuple(Num.from(startsAt)),
      },
      runSpent: ZERO,
    };
  }
  if (layer.resets.includes('route')) {
    next = withSail(next, { own: { destination: 0 } });
  }
  if (layer.resets.includes('stamps')) {
    next = withSail(next, { held: 0, earned: 0 });
  }
  if (layer.resets.includes('stampUpgrades')) {
    next = {
      ...next,
      upgrades: Object.fromEntries(
        Object.entries(next.upgrades).filter(([id]) => !isStampUpgrade(id)),
      ),
    };
  }
  return next;
}

/** The currency a reset pays: `floor(k · sqrt(progress / goal))`; `Math.sqrt` is correctly rounded on every engine. */
export function layerGain(
  layer: PrestigeLayer,
  progress: Num,
  goal: Num,
): number {
  const ratio = Num.toNumber(Num.div(progress, goal));
  return Math.floor(layer.gain.k * Math.sqrt(ratio));
}

/** The state with `gain` added to the layer's currency, held and ever earned, in its record. */
export function payLayer(
  layer: PrestigeLayer,
  state: GameState,
  gain: number,
): GameState {
  const record = state.layers[layer.id];
  return {
    ...state,
    layers: {
      ...state.layers,
      [layer.id]: {
        ...record,
        held: record.held + gain,
        earned: record.earned + gain,
      },
    },
  };
}

/** How many times the layer has been done, as its record counts them. */
export function timesDone(layer: PrestigeLayer, state: GameState): number {
  return state.layers[layer.id].timesDone;
}

/** The global production factor from the layer's currency ever earned: spending it never lowers it. */
export function everEarnedMultiplier(
  layer: PrestigeLayer,
  state: GameState,
): number {
  return 1 + state.layers[layer.id].earned * layer.everEarnedBonus;
}

/** Set Sail's route: the destination it is at. */
interface RouteAt {
  readonly destination: number;
}

/** Passport Stamps held and ever earned. */
interface Stamps {
  readonly held: number;
  readonly earned: number;
}

/** What a reset clears, by reset. */
interface Cleared {
  readonly encounters: Readonly<Record<string, number>>;
  /** Understanding held now, and what it starts at after the reset. */
  readonly understanding: { readonly held: Num; readonly startsAt: number };
  readonly route: RouteAt;
  readonly stamps: Stamps;
  /** The stamp upgrades owned, by id and level. */
  readonly stampUpgrades: Readonly<Record<string, number>>;
}

/** What a layer that does not reset it keeps, by reset. */
interface Kept {
  readonly encounters: Readonly<Record<string, number>>;
  readonly understanding: Num;
  readonly route: RouteAt;
  readonly stamps: Stamps;
  readonly stampUpgrades: Readonly<Record<string, number>>;
}

/** What every layer keeps. */
interface AlwaysKept {
  readonly words: number;
  readonly cards: number;
  /** Upgrade levels owned, added over every upgrade. */
  readonly upgradeLevels: number;
  readonly grammarNodes: number;
  /** The layer's currency held after the reset pays. */
  readonly currency: number;
}

/** The preview of a layer's reset (DN3, DN6): exactly what is cleared, what is kept and what is gained. */
export interface LayerPreview<R extends ResetKey> {
  readonly resets: Pick<Cleared, R>;
  readonly keeps: Omit<Kept, R> & AlwaysKept;
  readonly gains: {
    readonly currency: PrestigeLayer['currency'];
    readonly amount: number;
  };
}

/** What the caller reads for a preview: Understanding held, the starting grant and the gain. */
export interface PreviewReads {
  readonly held: Num;
  readonly startsAt: number;
  readonly gain: number;
}

/** The preview of `layer`'s reset now, built from its reset list alone. */
export function layerPreview<R extends ResetKey>(
  layer: PrestigeLayer<R>,
  state: GameState,
  { held, startsAt, gain }: PreviewReads,
): LayerPreview<R> {
  const sail = state.layers.sail;
  const route = { destination: sail.own.destination };
  const stamps = { held: sail.held, earned: sail.earned };
  const stampUpgrades = Object.fromEntries(
    Object.entries(state.upgrades).filter(([id]) => isStampUpgrade(id)),
  );
  const cleared: Cleared = {
    encounters: state.owned,
    understanding: { held, startsAt },
    route,
    stamps,
    stampUpgrades,
  };
  const kept: Kept = {
    encounters: state.owned,
    understanding: held,
    route,
    stamps,
    stampUpgrades,
  };
  const resets: Partial<Cleared> = {};
  const keeps: Partial<Kept> = {};
  for (const key of Object.keys(RESETS) as ResetKey[]) {
    if ((layer.resets as readonly ResetKey[]).includes(key)) {
      Object.assign(resets, { [key]: cleared[key] });
    } else {
      Object.assign(keeps, { [key]: kept[key] });
    }
  }
  const always: AlwaysKept = {
    words: Object.keys(state.words).length,
    cards: state.cards.length,
    upgradeLevels: Object.values(state.upgrades).reduce((a, b) => a + b, 0),
    grammarNodes: state.grammar.length,
    currency: state.layers[layer.id].held + gain,
  };
  return {
    resets: resets as Pick<Cleared, R>,
    keeps: { ...keeps, ...always } as Omit<Kept, R> & AlwaysKept,
    gains: { currency: layer.currency, amount: gain },
  };
}
