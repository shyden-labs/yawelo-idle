import { readFileSync } from 'node:fs';
import { canonicalHash, type Json } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { load, loadBlob, save, toBlob } from '../src/index.ts';
import { CONTENT_VERSION, played } from './states.ts';

/**
 * One save record per prestige layer (#1367; layered prestige design §2.1):
 * times done, currency held, currency ever earned and the layer's own state.
 * A version-2 save is lifted to it from its six Set Sail fields (AC2), and a
 * record for a layer this build does not know is kept untouched (AC4).
 */

type Body = Record<string, unknown> & {
  state: Record<string, unknown>;
  logHead: { seq: number; stateHash: string };
};

function v2(): Body {
  return JSON.parse(
    readFileSync(new URL('../fixtures/save-v2.json', import.meta.url), 'utf8'),
  ) as Body;
}

/** The v2 fixture with its state changed and its log head re-hashed to match. */
function v2With(change: Record<string, unknown>): Body {
  const body = v2();
  const state = { ...body.state, ...change };
  return {
    ...body,
    state,
    logHead: { ...body.logHead, stateHash: canonicalHash(state) },
  };
}

function loaded(raw: unknown) {
  const result = load(raw);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result.save;
}

describe('the save holds one record per layer (AC1)', () => {
  it('writes the homecoming record beside Set Sail, and no Mastery replays', () => {
    const state = loaded(save(played(), {}, CONTENT_VERSION)).state;
    expect(state.layers.homecoming).toEqual({
      timesDone: 0,
      held: 0,
      earned: 0,
      own: {},
    });
    expect(Object.keys(state.layers.sail.own).sort()).toEqual([
      'destination',
      'finale',
      'reached',
    ]);
  });

  it('refuses a homecoming record whose own state holds anything, naming it', () => {
    const written = JSON.parse(
      JSON.stringify(save(played(), {}, CONTENT_VERSION)),
    ) as { state: { layers: { homecoming: { own: unknown } } } };
    written.state.layers.homecoming.own = { voyages: 1 };
    const result = load(written);
    expect(
      !result.ok &&
        result.refusal.kind === 'notASave' &&
        result.refusal.issues.some((issue) =>
          issue.startsWith('state.layers.homecoming.own'),
        ),
    ).toBe(true);
  });

  it('writes the Set Sail record and no Set Sail field outside it', () => {
    const state = loaded(save(played(), {}, CONTENT_VERSION)).state;
    expect(Object.keys(state.layers.sail).sort()).toEqual(
      ['earned', 'held', 'own', 'timesDone'].sort(),
    );
    for (const key of [
      'stamps',
      'stampsEarned',
      'destination',
      'reached',
      'finale',
      'replays',
    ]) {
      expect(Object.keys(state)).not.toContain(key);
    }
  });

  it.each([
    ['timesDone', -1],
    ['held', 1.5],
    ['earned', 'many'],
  ])('refuses a Set Sail record whose %s is %s, naming it', (field, value) => {
    const state = played();
    const bad = {
      ...state,
      layers: {
        ...state.layers,
        sail: { ...state.layers.sail, [field]: value },
      },
    };
    const result = load(save(bad, {}, CONTENT_VERSION));
    expect(
      !result.ok &&
        result.refusal.kind === 'notASave' &&
        result.refusal.issues.some((issue) =>
          issue.startsWith(`state.layers.sail.${field}`),
        ),
    ).toBe(true);
  });
});

describe('the migration from v2 (AC2)', () => {
  it("lifts the real v2 save's six Set Sail fields into the record", () => {
    const before = v2().state;
    expect(loaded(v2()).state.layers).toEqual({
      sail: {
        timesDone: 5,
        held: before.stamps,
        earned: before.stampsEarned,
        own: { destination: 5, reached: 5, finale: false },
      },
      homecoming: { timesDone: 0, held: 0, earned: 0, own: {} },
    });
  });

  it('counts the times done as destinations reached plus every replay', () => {
    const after = loaded(
      v2With({
        reached: 11,
        destination: 6,
        finale: true,
        replays: { 'r1-d2': 2, 'r0-d1': 1 },
      }),
    ).state.layers.sail;
    expect(after.timesDone).toBe(14);
    expect(after.own).toEqual({ destination: 6, reached: 11, finale: true });
  });

  it('keeps every other field of the state as it was', () => {
    const moved = new Set([
      'stamps',
      'stampsEarned',
      'destination',
      'reached',
      'finale',
      'replays',
    ]);
    const before = Object.entries(v2().state).filter(
      ([key]) => !moved.has(key),
    );
    // lastTap is version 5's (#1491), not this step's.
    const after = Object.entries(loaded(v2()).state).filter(
      ([key]) => key !== 'layers' && key !== 'lastTap',
    );
    expect(Object.fromEntries(after)).toEqual(Object.fromEntries(before));
  });
});

function v3(): Body {
  return JSON.parse(
    readFileSync(new URL('../fixtures/save-v3.json', import.meta.url), 'utf8'),
  ) as Body;
}

/** The v3 fixture with its state changed and its log head re-hashed to match. */
function v3With(
  change: (state: Record<string, unknown>) => Record<string, unknown>,
): Body {
  const body = v3();
  const state = change(body.state);
  return {
    ...body,
    state,
    logHead: { ...body.logHead, stateHash: canonicalHash(state) },
  };
}

describe('the migration from v3 (#1368)', () => {
  it("gives the real v3 save a homecoming record with nothing done, Set Sail's kept", () => {
    const before = v3().state.layers as {
      sail: { held: number; earned: number };
    };
    expect(loaded(v3()).state.layers).toEqual({
      sail: {
        timesDone: 5,
        held: before.sail.held,
        earned: before.sail.earned,
        own: { destination: 5, reached: 5, finale: false },
      },
      homecoming: { timesDone: 0, held: 0, earned: 0, own: {} },
    });
  });

  it('drops Mastery replays, keeping the sails they counted', () => {
    const replayed = v3With((state) => {
      const layers = state.layers as { sail: Record<string, unknown> };
      return {
        ...state,
        layers: {
          ...layers,
          sail: {
            ...layers.sail,
            timesDone: 14,
            own: {
              destination: 6,
              reached: 11,
              finale: true,
              replays: { 'r1-d2': 2, 'r0-d1': 1 },
            },
          },
        },
      };
    });
    const after = loaded(replayed).state.layers.sail;
    expect(after.timesDone).toBe(14);
    expect(after.own).toEqual({ destination: 6, reached: 11, finale: true });
  });

  it('keeps a record for a layer this build does not know, as it was', () => {
    const tide = { timesDone: 1, held: 0, earned: 1, own: { k: [1] } };
    const kept = v3With((state) => ({
      ...state,
      layers: { ...(state.layers as Record<string, unknown>), tide },
    }));
    expect(loaded(kept).state.layers['tide']).toEqual(tide);
  });

  it('keeps every other field of the state as it was', () => {
    // lastTap is version 5's (#1491), not this step's.
    const strip = (state: object) =>
      Object.fromEntries(
        Object.entries(state).filter(
          ([key]) => key !== 'layers' && key !== 'lastTap',
        ),
      );
    expect(strip(loaded(v3()).state)).toEqual(strip(v3().state));
  });
});

describe('a record for a layer this build does not know (AC4)', () => {
  const tide = {
    timesDone: 2,
    held: 3,
    earned: 9,
    own: {
      souvenirs: ['s-1', 's-2'],
      modifiers: { calm: [1, null, true, 'x'] },
    },
  };

  function withUnknown() {
    const state = played();
    return { ...state, layers: { ...state.layers, tide } };
  }

  it('loads, kept untouched', () => {
    expect(
      loaded(save(withUnknown(), {}, CONTENT_VERSION)).state.layers,
    ).toEqual(withUnknown().layers);
  });

  it('holding a __proto__ key is refused, never loaded without it', () => {
    // JSON.parse makes `__proto__` an own key, as a save's text would.
    const own = JSON.parse('{"__proto__":{"polluted":true}}') as Json;
    const state = played();
    const written = save(
      {
        ...state,
        layers: { ...state.layers, tide: { ...tide, own } },
      },
      {},
      CONTENT_VERSION,
    );
    expect(load(JSON.parse(JSON.stringify(written))).ok).toBe(false);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('comes back from a stored blob byte for byte', () => {
    const blob = toBlob(save(withUnknown(), {}, CONTENT_VERSION));
    const result = loadBlob(blob);
    if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
    expect(toBlob(result.save)).toEqual(blob);
  });
});
