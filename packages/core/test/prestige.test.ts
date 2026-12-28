import { describe, expect, it } from 'vitest';
import { BALANCE, type PrestigeLayer, type ResetKey } from '../src/balance';
import { simMs, wallMs } from '../src/clock';
import { Num } from '../src/num';
import {
  applyResets,
  everEarnedMultiplier,
  layerGain,
  layerPreview,
  NEVER_RESET,
  payLayer,
  refusedResets,
  timesDone,
} from '../src/prestige';
import { initialState, withSail, type GameState } from '../src/state';

/**
 * The prestige framework (#1366, layered prestige design §2.1): every layer
 * is data in `BALANCE.prestige`, and these functions read that data, so a
 * new layer needs no new reset, payment or preview code.
 */

/** What the caller reads from production: Understanding held, the starting grant, the gain. */
const READ = { held: Num.from(900), startsAt: 200, gain: 4 };

/** A layer like Set Sail that resets exactly `resets`. */
function layer<R extends ResetKey>(resets: readonly R[]): PrestigeLayer<R> {
  return { ...BALANCE.prestige.sail, resets };
}

/** A state mid-run: Encounters owned, Understanding held and spent, learning held. */
function midRun(): GameState {
  const start = initialState(wallMs(Date.UTC(2027, 0, 4)), 7);
  return withSail(
    {
      ...start,
      sim: simMs(60_000),
      anchor: { sim: simMs(60_000), understanding: Num.toTuple(Num.from(900)) },
      owned: { e0: 3, e1: 1 },
      runSpent: Num.toTuple(Num.from(400)),
      cards: ['c0', 'c1'],
      grammar: ['g0'],
      upgrades: { a: 2, b: 1 },
    },
    {
      timesDone: 7,
      held: 5,
      earned: 12,
      own: { reached: 4 },
    },
  );
}

describe('a reset list never holds learning (AC4)', () => {
  it.each(NEVER_RESET)('refuses a layer that resets %s', (key) => {
    expect(refusedResets(['encounters', key])).toEqual([key]);
  });

  it('refuses a reset the framework does not know', () => {
    expect(refusedResets(['understanding', 'tides'])).toEqual(['tides']);
  });

  it("accepts a list of known resets, the homecoming's included (#1368)", () => {
    expect(
      refusedResets([
        'encounters',
        'understanding',
        'route',
        'stamps',
        'stampUpgrades',
      ]),
    ).toEqual([]);
  });

  it.each(Object.entries(BALANCE.prestige))(
    'layer %s resets nothing it must keep',
    (_id, data) => {
      expect(refusedResets(data.resets)).toEqual([]);
    },
  );

  it('types a learning reset as an error', () => {
    // @ts-expect-error words are learning, which no layer resets (DN3).
    const words: ResetKey = 'words';
    expect(words).toBe('words');
  });
});

describe('applyResets clears what the layer lists and nothing else (AC3)', () => {
  it('a layer resetting nothing changes nothing', () => {
    const state = midRun();
    expect(applyResets(layer([]), state, 200)).toEqual(state);
  });

  it('resetting Encounters removes every one owned', () => {
    const state = midRun();
    expect(applyResets(layer(['encounters']), state, 200)).toEqual({
      ...state,
      owned: {},
    });
  });

  it('resetting Understanding leaves the starting grant, nothing spent', () => {
    const state = midRun();
    expect(applyResets(layer(['understanding']), state, 200)).toEqual({
      ...state,
      anchor: { sim: state.sim, understanding: Num.toTuple(Num.from(200)) },
      runSpent: Num.toTuple(Num.from(0)),
    });
  });
});

describe('the currency a layer pays', () => {
  it.each([
    [4, 6],
    [1, 3],
    [0.5, 2],
    [0.8, 2],
  ])('progress %d times the goal pays %d', (ratio, paid) => {
    expect(
      layerGain(BALANCE.prestige.sail, Num.from(ratio * 1000), Num.from(1000)),
    ).toBe(paid);
  });

  it('gives its ever-earned bonus per unit ever earned', () => {
    expect(everEarnedMultiplier(BALANCE.prestige.sail, midRun())).toBe(
      1 + 12 * 0.1,
    );
  });
});

describe('the preview lists exactly what is reset, kept and gained (AC3)', () => {
  const always = {
    words: 0,
    cards: 2,
    upgradeLevels: 3,
    grammarNodes: 1,
    currency: 9,
  };
  /** The homecoming's resets (#1368), kept by every layer here but the last test's. */
  const voyage = {
    route: { destination: 0 },
    stamps: { held: 5, earned: 12 },
    stampUpgrades: {},
  };

  it('a layer resetting nothing keeps both', () => {
    expect(layerPreview(layer([]), midRun(), READ)).toEqual({
      resets: {},
      keeps: {
        ...always,
        ...voyage,
        encounters: { e0: 3, e1: 1 },
        understanding: Num.from(900),
      },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting Encounters keeps Understanding', () => {
    expect(layerPreview(layer(['encounters']), midRun(), READ)).toEqual({
      resets: { encounters: { e0: 3, e1: 1 } },
      keeps: { ...always, ...voyage, understanding: Num.from(900) },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting Understanding keeps Encounters', () => {
    expect(layerPreview(layer(['understanding']), midRun(), READ)).toEqual({
      resets: { understanding: { held: Num.from(900), startsAt: 200 } },
      keeps: { ...always, ...voyage, encounters: { e0: 3, e1: 1 } },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting both keeps only what is always kept', () => {
    expect(
      layerPreview(layer(['encounters', 'understanding']), midRun(), READ),
    ).toEqual({
      resets: {
        encounters: { e0: 3, e1: 1 },
        understanding: { held: Num.from(900), startsAt: 200 },
      },
      keeps: { ...always, ...voyage },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting the route, stamps and stamp upgrades lists them, with the stamp upgrades owned (#1368)', () => {
    const owning = {
      ...midRun(),
      upgrades: { a: 2, startingUnderstanding: 1 },
    };
    const preview = layerPreview(
      layer(['route', 'stamps', 'stampUpgrades']),
      owning,
      READ,
    );
    expect(preview.resets).toEqual({
      route: { destination: 0 },
      stamps: { held: 5, earned: 12 },
      stampUpgrades: { startingUnderstanding: 1 },
    });
    expect(Object.keys(preview.keeps)).not.toContain('route');
  });
});

describe('every layer keeps one record in the state (#1367 AC1)', () => {
  it('a new game holds the Set Sail and homecoming records with nothing done', () => {
    expect(initialState(wallMs(Date.UTC(2027, 0, 4)), 7).layers).toEqual({
      sail: {
        timesDone: 0,
        held: 0,
        earned: 0,
        own: { destination: 0, reached: 0, finale: false },
      },
      homecoming: { timesDone: 0, held: 0, earned: 0, own: {} },
    });
  });

  it.each([
    'stamps',
    'stampsEarned',
    'destination',
    'reached',
    'finale',
    'replays',
  ])('holds no %s outside the record', (key) => {
    expect(
      Object.keys(initialState(wallMs(Date.UTC(2027, 0, 4)), 7)),
    ).not.toContain(key);
  });

  it("pays the gain into the record's held and ever-earned counts, nothing else", () => {
    expect(payLayer(BALANCE.prestige.sail, midRun(), 4)).toEqual(
      withSail(midRun(), { held: 9, earned: 16 }),
    );
  });

  it('reads the times done from the record', () => {
    const state = midRun();
    const counted = {
      ...state,
      layers: {
        ...state.layers,
        sail: { ...state.layers.sail, timesDone: 11 },
      },
    };
    expect(timesDone(BALANCE.prestige.sail, counted)).toBe(11);
  });
});

describe('withSail changes only the Set Sail record (#1367)', () => {
  const start = initialState(wallMs(Date.UTC(2027, 0, 4)), 7);

  it('sets the counts given and keeps the rest of the record', () => {
    expect(withSail(start, { held: 4 }).layers.sail).toEqual({
      ...start.layers.sail,
      held: 4,
    });
  });

  it("merges the own state given into the layer's own state", () => {
    expect(withSail(start, { own: { reached: 3 } }).layers.sail.own).toEqual({
      ...start.layers.sail.own,
      reached: 3,
    });
  });

  it('keeps every other layer and every other field', () => {
    const other = { ...start, layers: { ...start.layers, tide: [1] } };
    const { layers, ...rest } = withSail(other, { earned: 2 });
    const { layers: before, ...unchanged } = other;
    expect(rest).toEqual(unchanged);
    expect(layers).toEqual({
      ...before,
      sail: { ...before.sail, earned: 2 },
    });
  });
});
