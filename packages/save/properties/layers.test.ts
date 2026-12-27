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

const sail = fc.record({
  timesDone: count,
  held: count,
  earned: count,
  own: fc.record({
    destination: count,
    reached: count,
    finale: fc.boolean(),
    replays: fc.dictionary(fc.string({ minLength: 1 }), count),
  }),
});

/** A layer this build does not know: any JSON at an id that is not a known layer's. */
const unknownLayers = fc.dictionary(
  fc
    .string({ minLength: 1 })
    .filter((id) => id !== 'sail' && id !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);

/** The state's layer records, read without naming their type. */
function layersOf(state: object): unknown {
  return (state as { readonly layers?: unknown }).layers;
}

describe('a layer record (#1367 AC3)', () => {
  it('comes back unchanged through export, import and cloud sync', async () => {
    await fc.assert(
      fc.property(sail, unknownLayers, async (record, others) => {
        const layers = { ...others, sail: record };
        const state = { ...played(), layers };
        const exported = toBlob(save(state, {}, CONTENT_VERSION));
        const synced = await openSave(K, await sealSave(K, exported));
        const result = loadBlob(synced);
        if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
        expect(layersOf(result.save.state)).toEqual(layers);
      }),
      { numRuns: RUNS },
    );
  });
});
