import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HOUR_MS, wallMs } from '../src/clock';
import type { Course } from '../src/course';
import type { GameEvent } from '../src/events';
import { apply, replay } from '../src/log';
import { advance } from '../src/sim';
import type { GameState } from '../src/state';
import { before, course, firstWord, TYPES } from '../test/log-laws';

/**
 * The lifetime counters over random logs (#300 AC5): replaying a log counts
 * what living it did, refused events included, and so does living it with
 * the clock advanced part of the way before any event, as a screen does.
 */

interface Step {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly afterMs: number;
  /** How far of `afterMs` a screen advanced to first, in percent. */
  readonly seenAt: number;
}

function steps(c: Course): fc.Arbitrary<readonly Step[]> {
  const encounters = c.regions[0]?.encounters.map(({ id }) => id) ?? [];
  const fields = fc.oneof(
    fc.constantFrom<Readonly<Record<string, unknown>>>(
      { type: 'resume' },
      { type: 'listen' },
      { type: 'pickUpWord' },
      { type: 'collectJourney', slot: 0 },
      { type: 'startJourney', slot: 0, durationId: '2h' },
      { type: 'buyUpgrade', id: 'offlineCap' },
      { type: 'setSail' },
    ),
    fc.record({
      type: fc.constant('buyEncounter'),
      id: fc.constantFrom(...encounters, 'noSuchEncounter'),
      count: fc.integer({ min: 1, max: 20 }),
    }),
    fc.record({
      type: fc.constantFrom('answerReview', 'answerPractice'),
      itemId: fc.constantFrom(firstWord(c), 'noSuchWord'),
      correct: fc.boolean(),
      latencyMs: fc.integer({ min: 0, max: 60_000 }),
      promptType: fc.constantFrom('choice', 'typed', 'tiles'),
    }),
    fc.record({
      type: fc.constant('setAutomation'),
      enabled: fc.boolean(),
      intervalMs: fc.constant(10_000),
    }),
  );
  return fc.array(
    fc.record({
      fields,
      afterMs: fc.integer({ min: 0, max: 3 * HOUR_MS }),
      seenAt: fc.integer({ min: 0, max: 100 }),
    }),
    { minLength: 1, maxLength: 12 },
  );
}

/** Each step as the event it sends, from `state`'s own time and seq. */
function eventsOf(state: GameState, each: readonly Step[]): GameEvent[] {
  let wall: number = state.wall;
  return each.map(({ fields, afterMs }, index) => {
    wall += afterMs;
    return {
      ...fields,
      seq: state.seq + 1 + index,
      wallMs: wallMs(wall),
    } as unknown as GameEvent;
  });
}

describe('the counters over any log (#300 AC5)', () => {
  it('a replay counts what living it, looked at on the way, counted', async () => {
    const c = course();
    let moved = 0;
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: TYPES.length - 1 }),
        steps(c),
        (index, each) => {
          const start = before(c, index);
          const events = eventsOf(start, each);
          let lived = start;
          for (const [i, event] of events.entries()) {
            const { afterMs, seenAt } = each[i] ?? { afterMs: 0, seenAt: 0 };
            const seen = wallMs(
              event.wallMs - Math.floor((afterMs * (100 - seenAt)) / 100),
            );
            const result = apply(c, advance(c, lived, seen).state, event);
            if (result.ok) lived = result.state;
          }
          const { stats } = replay(c, start, events).state;
          expect(stats).toEqual(lived.stats);
          if (JSON.stringify(stats) !== JSON.stringify(start.stats)) moved += 1;
        },
      ),
      { numRuns: 200 },
    );
    expect(moved).toBeGreaterThan(50);
  });
});
