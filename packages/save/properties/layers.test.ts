import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  loadBlob,
  openSave,
  SAVE_KEY_LENGTH,
  save,
  sealSave,
  toBlob,
} from '../src/index.ts';
import { CONTENT_VERSION, played } from '../test/states.ts';

/**
 * #1367 AC3: any layer record round-trips unchanged through export (the
 * stored blob), import (`loadBlob`) and cloud sync (sealed under the save
 * key, opened again), for Set Sail's record and for a layer the build does
 * not know. Chosen cases: test/layers.test.ts.
 */

const RUNS = 200;
const K = new Uint8Array(SAVE_KEY_LENGTH).fill(9);
const count = fc.nat();
/** Keys a save refuses (#1394): each names an object's prototype. */
const RESERVED = ['__proto__', 'constructor', 'prototype'];

const sail = fc.record({
  timesDone: count,
  held: count,
  earned: count,
  own: fc.record({
    destination: count,
    reached: count,
    finale: fc.boolean(),
  }),
});

/** The homecoming's record (#1368): its counts, and no own state yet. */
const homecoming = fc.record({
  timesDone: count,
  held: count,
  earned: count,
  own: fc.constant({}),
});

/**
 * Any JSON a save's text can hold: drawn values pass through JSON, as a save
 * does, so `-0` arrives as `0`. A key naming an object's prototype is left
 * out: a save holding one is refused by name (#1394, test/layers.test.ts).
 */
const json = fc
  .jsonValue()
  .map((value) => JSON.parse(JSON.stringify(value)) as unknown)
  .filter((value) =>
    RESERVED.every((key) => !JSON.stringify(value).includes(`"${key}":`)),
  );

/** A layer this build does not know: any JSON at an id that is not a known layer's. */
const unknownLayers = fc.dictionary(
  fc
    .string({ minLength: 1 })
    .filter(
      (id) => id !== 'sail' && id !== 'homecoming' && !RESERVED.includes(id),
    ),
  json,
  { maxKeys: 3 },
);

describe('a layer record (#1367 AC3)', () => {
  it('comes back unchanged through export, import and cloud sync', async () => {
    await fc.assert(
      fc.property(
        sail,
        homecoming,
        unknownLayers,
        async (record, home, others) => {
          const layers = { ...others, sail: record, homecoming: home };
          const state = { ...played(), layers };
          const exported = toBlob(save(state, {}, CONTENT_VERSION));
          const synced = await openSave(K, await sealSave(K, exported));
          const result = loadBlob(synced);
          if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
          expect(result.save.state.layers).toEqual(layers);
        },
      ),
      { numRuns: RUNS },
    );
  });
});
