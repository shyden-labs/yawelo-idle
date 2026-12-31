import { readdirSync, readFileSync } from 'node:fs';
import { canonicalHash, initialStats } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { load, MIGRATIONS, SAVE_VERSION } from '../src/index.ts';
import { CONTENT_VERSION } from './states.ts';

/**
 * Golden saves (#158 AC4): one fixture per save version, written by the app
 * of that version and never edited. Each migration loads the fixture of the
 * version it migrates from; the current version's fixture must load as it
 * is, so a change to the state's shape without a new version and its
 * migration fails here. The fixture set is derived from the chain: a version
 * with no fixture fails, and so does a fixture with no version.
 */

const FIXTURES = new URL('../fixtures/', import.meta.url);

function fixture(version: number): unknown {
  return JSON.parse(
    readFileSync(new URL(`save-v${String(version)}.json`, FIXTURES), 'utf8'),
  ) as unknown;
}

/**
 * The state hash of `played()` (test/states.ts) when `save-v1.json` was
 * written from it, 2026-11-15. The fixture is frozen; the game's balance
 * may move `played()` since.
 */
const V1_STATE_HASH =
  '905bbe585c82f13be0c9e97b13a657c5f6faf7e41ecbd5f4fcd4bd50523b981b';

describe('the golden fixtures', () => {
  it('are one per save version, from 1 to the current one', () => {
    const versions = Array.from(
      { length: SAVE_VERSION },
      (_, index) => index + 1,
    );
    expect(readdirSync(FIXTURES).sort()).toEqual(
      versions.map((version) => `save-v${String(version)}.json`).sort(),
    );
    expect(MIGRATIONS.map((migration) => migration.from)).toEqual(
      versions.slice(0, -1),
    );
  });

  it(`loads the current version's fixture (v${String(SAVE_VERSION)}) as it is`, () => {
    const result = load(fixture(SAVE_VERSION));
    expect(result.ok && result.save.saveVersion).toBe(SAVE_VERSION);
    expect(result.ok && result.save.contentVersion).toBe(CONTENT_VERSION);
  });

  it('reads the v1 fixture back to the state it was written from, nothing counted yet', () => {
    const result = load(fixture(1));
    if (!result.ok) throw new Error('the v1 fixture was refused');
    // Version 3 moved Set Sail's six fields into its record (#1367), and
    // version 4 dropped the Mastery replays (#1368), which version 1 wrote
    // empty: put them back where version 1 kept them to compare with what
    // it wrote. The homecoming's record, added at version 4, and the last
    // credited tap, added at version 5 (#1491), are set aside.
    const { stats, layers, lastTap, ...rest } = result.save.state;
    expect(lastTap).toBeNull();
    const { held, earned, own } = layers.sail;
    expect(layers.homecoming).toEqual({
      timesDone: 0,
      held: 0,
      earned: 0,
      own: {},
    });
    expect(
      canonicalHash({
        ...rest,
        stamps: held,
        stampsEarned: earned,
        ...own,
        replays: {},
      }),
    ).toBe(V1_STATE_HASH);
    expect(stats).toEqual(initialStats());
  });
});

describe('a v1 save that does not hold together', () => {
  const v1 = (): Record<string, Record<string, unknown>> =>
    fixture(1) as Record<string, Record<string, unknown>>;

  it('whose state was changed after it was hashed is still refused', () => {
    const { state, ...rest } = v1();
    expect(load({ ...rest, state: { ...state, stamps: 999_999 } })).toEqual({
      ok: false,
      refusal: { kind: 'headMismatch' },
    });
  });

  it.each([
    ['no state', { state: undefined }, 'state: '],
    ['no log head', { logHead: undefined }, 'logHead: '],
    ['a number that is not finite', { state: { sim: Infinity } }, 'state.sim'],
  ])('with %s is refused, naming it', (_name, change, issue) => {
    const result = load({ ...v1(), ...change });
    expect(
      !result.ok &&
        result.refusal.kind === 'notASave' &&
        result.refusal.issues.some((each) => each.startsWith(issue)),
    ).toBe(true);
  });
});

// One test per migration, generated from the chain at collection time.
for (const migration of MIGRATIONS) {
  describe(`the migration from v${String(migration.from)}`, () => {
    it(`loads the v${String(migration.from)} fixture to the current version`, () => {
      const result = load(fixture(migration.from));
      expect(result.ok && result.migratedFrom).toBe(migration.from);
      expect(result.ok && result.save.saveVersion).toBe(SAVE_VERSION);
    });
  });
}
