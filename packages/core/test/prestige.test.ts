import { describe, expect, it } from 'vitest';
import { syntheticCourse } from '../fixtures/synthetic-course';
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
import { initialState, type GameState } from '../src/state';

/**
 * The prestige framework (#1366, layered prestige design §2.1): every layer
 * is data in `BALANCE.prestige`, and these functions read that data, so a
 * new layer needs no new reset, payment or preview code.
 */

const course = syntheticCourse(1);

/** A layer like Set Sail that resets exactly `resets`. */
function layer<R extends ResetKey>(resets: readonly R[]): PrestigeLayer<R> {
  return { ...BALANCE.prestige.sail, resets };
}

/** A state mid-run: Encounters owned, Understanding held and spent, learning held. */
function midRun(): GameState {
  const start = initialState(wallMs(Date.UTC(2027, 0, 4)), 7);
  return {
    ...start,
    sim: simMs(60_000),
    anchor: { sim: simMs(60_000), understanding: Num.toTuple(Num.from(900)) },
    owned: { e0: 3, e1: 1 },
    runSpent: Num.toTuple(Num.from(400)),
    stamps: 5,
    stampsEarned: 12,
    cards: ['c0', 'c1'],
    grammar: ['g0'],
    upgrades: { a: 2, b: 1 },
    reached: 4,
    replays: { 'r0-d0': 2, 'r0-d1': 1 },
  };
}

describe('a reset list never holds learning (AC4)', () => {
  it.each(NEVER_RESET)('refuses a layer that resets %s', (key) => {
    expect(refusedResets(['encounters', key])).toEqual([key]);
  });

  it('refuses a reset the framework does not know', () => {
    expect(refusedResets(['understanding', 'route'])).toEqual(['route']);
  });

  it('accepts a list of known resets', () => {
    expect(refusedResets(['encounters', 'understanding'])).toEqual([]);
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
  ])('progress %d times the goal pays %d', (ratio, paid) => {
    expect(
      layerGain(BALANCE.prestige.sail, Num.from(ratio * 1000), Num.from(1000)),
    ).toBe(paid);
  });

  it('adds the gain to the held and the ever-earned counts', () => {
    const state = midRun();
    expect(payLayer(BALANCE.prestige.sail, state, 4)).toEqual({
      ...state,
      stamps: 9,
      stampsEarned: 16,
    });
  });

  it('counts the sails done: destinations reached plus replays', () => {
    expect(timesDone(BALANCE.prestige.sail, midRun())).toBe(7);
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

  it('a layer resetting nothing keeps both', () => {
    expect(layerPreview(layer([]), course, midRun(), 4, 200)).toEqual({
      resets: {},
      keeps: { ...always, encounters: { e0: 3, e1: 1 }, understanding: Num.from(900) },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting Encounters keeps Understanding', () => {
    expect(
      layerPreview(layer(['encounters']), course, midRun(), 4, 200),
    ).toEqual({
      resets: { encounters: { e0: 3, e1: 1 } },
      keeps: { ...always, understanding: Num.from(900) },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting Understanding keeps Encounters', () => {
    expect(
      layerPreview(layer(['understanding']), course, midRun(), 4, 200),
    ).toEqual({
      resets: { understanding: { held: Num.from(900), startsAt: 200 } },
      keeps: { ...always, encounters: { e0: 3, e1: 1 } },
      gains: { currency: 'stamps', amount: 4 },
    });
  });

  it('a layer resetting both keeps only what is always kept', () => {
    expect(
      layerPreview(
        layer(['encounters', 'understanding']),
        course,
        midRun(),
        4,
        200,
      ),
    ).toEqual({
      resets: {
        encounters: { e0: 3, e1: 1 },
        understanding: { held: Num.from(900), startsAt: 200 },
      },
      keeps: always,
      gains: { currency: 'stamps', amount: 4 },
    });
  });
});
