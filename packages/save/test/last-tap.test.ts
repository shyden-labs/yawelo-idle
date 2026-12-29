/**
 * The last credited tap's time is part of the save (#1491 AC2): the schema
 * carries it, a save from before it loads with none, so the next tap earns,
 * and a round trip keeps it.
 */
import { readFileSync } from 'node:fs';
import { canonicalHash, wallMs } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { load, save, SAVE_VERSION } from '../src/index.ts';
import { CONTENT_VERSION, played, START, throughJson } from './states.ts';

type Body = Record<string, unknown> & {
  state: Record<string, unknown>;
  logHead: { seq: number; stateHash: string };
};

function loaded(raw: unknown) {
  const result = load(raw);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result;
}

/**
 * A current save of `played()` whose state holds `lastTap`, or no such key
 * when it is `undefined`, hashed again.
 */
function writtenWith(lastTap: unknown): Body {
  const body = throughJson(save(played(), {}, CONTENT_VERSION)) as Body;
  const state: Record<string, unknown> = { ...body.state, lastTap };
  if (lastTap === undefined) delete state['lastTap'];
  return {
    ...body,
    state,
    logHead: { ...body.logHead, stateHash: canonicalHash(state) },
  };
}

describe('the last credited tap is saved (#1491 AC2)', () => {
  it('is version 5', () => {
    expect(SAVE_VERSION).toBe(5);
  });

  it.each([
    { name: 'a tap 5 s into the game', lastTap: wallMs(START + 5_000) },
    { name: 'no tap yet', lastTap: null },
  ])('a round trip keeps $name', ({ lastTap }) => {
    const state = { ...played(), lastTap };
    const result = loaded(throughJson(save(state, {}, CONTENT_VERSION)));
    expect(result.save.state.lastTap).toBe(lastTap);
  });

  it('a version 4 save loads with no last tap, so the next tap earns', () => {
    const v4: unknown = JSON.parse(
      readFileSync(
        new URL('../fixtures/save-v4.json', import.meta.url),
        'utf8',
      ),
    );
    const result = loaded(v4);
    expect(result.migratedFrom).toBe(4);
    expect(result.save.state.lastTap).toBeNull();
  });

  it.each([
    { name: 'a negative time', lastTap: -1 },
    { name: 'a string', lastTap: 'soon' },
    { name: 'a missing value', lastTap: undefined },
  ])('refuses $name, naming state.lastTap', ({ lastTap }) => {
    const result = load(writtenWith(lastTap));
    expect(
      !result.ok &&
        result.refusal.kind === 'notASave' &&
        result.refusal.issues.some((issue) =>
          issue.startsWith('state.lastTap'),
        ),
    ).toBe(true);
  });
});
