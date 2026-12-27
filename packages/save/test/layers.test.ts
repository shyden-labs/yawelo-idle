import { readFileSync } from 'node:fs';
import { canonicalHash, type Json } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { load, loadBlob, save, SAVE_VERSION, toBlob } from '../src/index.ts';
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
  it('is version 3', () => {
    expect(SAVE_VERSION).toBe(3);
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
        own: { destination: 5, reached: 5, finale: false, replays: {} },
      },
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
    expect(after.own).toEqual({
      destination: 6,
      reached: 11,
      finale: true,
      replays: { 'r1-d2': 2, 'r0-d1': 1 },
    });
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
    const after = Object.entries(loaded(v2()).state).filter(
      ([key]) => key !== 'layers',
    );
    expect(Object.fromEntries(after)).toEqual(Object.fromEntries(before));
  });
});

describe('a record for a layer this build does not know (AC4)', () => {
  const homecoming = {
    timesDone: 2,
    held: 3,
    earned: 9,
    own: {
      souvenirs: ['s-1', 's-2'],
      modifiers: { calm: [1, null, true, 'x'] },
    },
  };

  function withHomecoming() {
    const state = played();
    return { ...state, layers: { ...state.layers, homecoming } };
  }

  it('loads, kept untouched', () => {
    expect(
      loaded(save(withHomecoming(), {}, CONTENT_VERSION)).state.layers,
    ).toEqual(withHomecoming().layers);
  });

  it('holding a __proto__ key is refused, never loaded without it', () => {
    // JSON.parse makes `__proto__` an own key, as a save's text would.
    const own = JSON.parse('{"__proto__":{"polluted":true}}') as Json;
    const state = played();
    const written = save(
      {
        ...state,
        layers: { ...state.layers, homecoming: { ...homecoming, own } },
      },
      {},
      CONTENT_VERSION,
    );
    expect(load(JSON.parse(JSON.stringify(written))).ok).toBe(false);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  // The counterexample of PR #1389's coverage run 52074601516 (seed
  // 1416154170): a Set Sail replay keyed `__proto__` was refused as
  // `headMismatch`, as zod's record dropped the key (#1394). It is refused by
  // name now.
  it('refuses a Set Sail record whose replays hold __proto__, naming the key', () => {
    const state = played();
    const written = JSON.parse(
      JSON.stringify(save(state, {}, CONTENT_VERSION)),
    ) as { state: { layers: { sail: { own: { replays: unknown } } } } };
    written.state.layers.sail.own.replays = JSON.parse('{"__proto__":0}');
    expect(load(written)).toEqual({
      ok: false,
      refusal: {
        kind: 'notASave',
        issues: [
          'state.layers.sail.own.replays.__proto__: a key may not be __proto__, constructor or prototype',
        ],
      },
    });
  });

  it('comes back from a stored blob byte for byte', () => {
    const blob = toBlob(save(withHomecoming(), {}, CONTENT_VERSION));
    const result = loadBlob(blob);
    if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
    expect(toBlob(result.save)).toEqual(blob);
  });
});
