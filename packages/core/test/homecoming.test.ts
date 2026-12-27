import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { automationUnlocked } from '../src/automation';
import { wallMs } from '../src/clock';
import { BALANCE } from '../src/balance';
import { comeHome, homecomingAvailable, souvenirGain } from '../src/homecoming';
import { newWordMemory } from '../src/memory';
import { Num } from '../src/num';
import { understandingNow } from '../src/production';
import { setSail } from '../src/sail';
import type { GameState } from '../src/state';
import { globalMultiplier, startingUnderstanding } from '../src/upgrades';
import { view } from '../src/view';
import {
  at,
  course,
  goalU,
  LAST,
  n,
  ok,
  PLENTY_AT_6,
  refused,
  tuple,
} from './voyage-course';

/**
 * The homecoming (#1368; layered prestige design §3.1, §3.2): the second
 * prestige layer, at the voyage's last destination. The Mudik finale is the
 * first one; it resets the route, Passport Stamps and stamp upgrades, keeps
 * learning, cards, grammar, Insight upgrades and Pemandu, and pays souvenirs
 * by the voyage's whole progress.
 *
 * Literals: souvenirs = floor(3 x sqrt(stamps earned this voyage / (3 x 11))),
 * 11 being the sails of a 12-destination voyage, each paying 3 stamps at its
 * goal exactly; +10% production per souvenir ever earned.
 */

/** A game at the voyage's end, its goal met, with `earned` stamps this voyage. */
function atEnd(earned = 33, extra: Partial<GameState> = {}): GameState {
  return { ...at(LAST, { stampsEarned: earned, stampsHeld: earned }), ...extra };
}

describe('the homecoming is at the voyage end (AC1)', () => {
  it.each(Array.from({ length: LAST }, (_, i) => i))(
    'is refused at destination %s, before the last',
    (i) => {
      expect(homecomingAvailable(course, at(i))).toBe(false);
      expect(refused(comeHome(course, at(i)))).toEqual({
        kind: 'notVoyageEnd',
      });
    },
  );

  it('is refused at the last destination before its goal is met, saying how far off', () => {
    const s = at(LAST, { held: goalU(LAST) / 2 });
    expect(homecomingAvailable(course, s)).toBe(false);
    expect(refused(comeHome(course, s))).toMatchObject({
      kind: 'sailGoalUnmet',
    });
  });

  it('is available at the last destination once its goal is met', () => {
    expect(homecomingAvailable(course, atEnd())).toBe(true);
  });

  it('the first one is the Mudik finale: it sets the finale flag and its time', () => {
    const s = atEnd();
    const after = ok(comeHome(course, s));
    expect(after.layers.sail.own.finale).toBe(true);
    expect(after.stats.finaleAt).toBe(s.wall);
    expect(after.layers.homecoming.timesDone).toBe(1);
  });

  it('a later one counts again and keeps the finale time', () => {
    const first = ok(comeHome(course, atEnd()));
    const second = {
      ...at(LAST, { finale: true, homecomings: 1, stampsEarned: 33 }),
      stats: first.stats,
      wall: wallMs(first.wall + 1000),
    };
    const again = ok(comeHome(course, second));
    expect(again.layers.homecoming.timesDone).toBe(2);
    expect(again.stats.finaleAt).toBe(first.stats.finaleAt);
  });

  it('a new voyage can then sail on from the first destination', () => {
    const home = ok(comeHome(course, atEnd()));
    const ready = {
      ...home,
      anchor: { ...home.anchor, understanding: tuple(goalU(0) * 2) },
      words: { ...home.words, ...at(0).words },
    };
    expect(ok(setSail(course, ready)).layers.sail.own.destination).toBe(1);
  });
});

describe('what a homecoming resets and keeps (AC2)', () => {
  const before = (): GameState => {
    const s = atEnd();
    return {
      ...s,
      owned: { e2: 4 },
      insight: tuple(5),
      upgrades: {
        startingUnderstanding: 2,
        encounterDiscount: 1,
        pemanduEarly: 1,
        journeySlot2: 1,
        offlineCap: 3,
      },
      cards: ['c0', 'c1'],
      grammar: ['g0'],
      words: { ...s.words, extra: newWordMemory(s.wall) },
      automation: { enabled: true, intervalMs: s.automation.intervalMs },
    };
  };
  const after = (): GameState => ok(comeHome(course, before()));

  it('sets out again from the first destination', () => {
    expect(after().layers.sail.own.destination).toBe(0);
  });

  it('keeps the furthest destination reached, so Pemandu stays unlocked', () => {
    expect(after().layers.sail.own.reached).toBe(LAST);
    expect(automationUnlocked(course, before())).toBe(true);
    expect(automationUnlocked(course, after())).toBe(true);
    expect(after().automation).toEqual(before().automation);
  });

  it('clears the Passport Stamps held and ever earned', () => {
    expect(after().layers.sail.held).toBe(0);
    expect(after().layers.sail.earned).toBe(0);
  });

  it('clears every stamp upgrade and keeps every Insight upgrade', () => {
    expect(after().upgrades).toEqual({ journeySlot2: 1, offlineCap: 3 });
    expect(startingUnderstanding(after())).toBe(0);
  });

  it('owns no Encounters and holds no Understanding, with nothing spent', () => {
    const s = after();
    expect(s.owned).toEqual({});
    expect(n(understandingNow(course, s))).toBe(0);
    expect(n(Num.fromTuple(s.runSpent))).toBe(0);
  });

  it('keeps the words, their memory, the cards, grammar and Insight', () => {
    const [b, a] = [before(), after()];
    expect(a.words).toEqual(b.words);
    expect(a.cards).toEqual(b.cards);
    expect(a.grammar).toEqual(b.grammar);
    expect(a.insight).toEqual(b.insight);
    expect(a.journeys).toEqual(b.journeys);
  });

  it("keeps Set Sail's count of sails done", () => {
    expect(after().layers.sail.timesDone).toBe(before().layers.sail.timesDone);
  });
});

describe('souvenirs (AC3)', () => {
  it.each([
    [33, 3],
    [32, 2],
    [132, 6],
    [0, 0],
  ])('%s stamps earned this voyage pay %s souvenirs', (earned, souvenirs) => {
    expect(souvenirGain(course, atEnd(earned))).toBe(souvenirs);
    const after = ok(comeHome(course, atEnd(earned)));
    expect(after.layers.homecoming.held).toBe(souvenirs);
    expect(after.layers.homecoming.earned).toBe(souvenirs);
  });

  it('adds to the souvenirs held and ever earned', () => {
    const s = atEnd(132);
    const withSome = {
      ...s,
      layers: { ...s.layers, homecoming: { ...s.layers.homecoming, held: 1, earned: 4 } },
    };
    const after = ok(comeHome(course, withSome));
    expect(after.layers.homecoming.held).toBe(7);
    expect(after.layers.homecoming.earned).toBe(10);
  });

  it('waiting at the end adds nothing: the gain reads the stamps alone', () => {
    const s = atEnd(33);
    const later = { ...s, anchor: { ...s.anchor, understanding: tuple(goalU(LAST) * 1e6) } };
    expect(souvenirGain(course, later)).toBe(souvenirGain(course, s));
  });

  it("ending a voyage early never yields more souvenirs per day than finishing it (Pecorella's rule)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: LAST }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 1, max: 3650 }),
        (i, earned, days) => {
          const s = at(i, { stampsEarned: earned, held: PLENTY_AT_6 * 1e6 });
          const result = comeHome(course, s);
          const early = result.ok ? result.state.layers.homecoming.earned : 0;
          const finished = souvenirGain(course, atEnd(earned));
          // Only the last destination pays at all, so an earlier end yields
          // 0 a day, and the finished voyage at least that, at any length.
          expect(i === LAST || early === 0).toBe(true);
          expect(early / days).toBeLessThanOrEqual(finished / days);
        },
      ),
    );
  });
});

describe('the view shows the homecoming', () => {
  it('available at the voyage end, with the souvenirs it pays', () => {
    const s = atEnd(132);
    expect(view(course, s, s.wall).homecoming).toEqual({
      available: true,
      souvenirs: 6,
    });
  });

  it('unavailable before the last destination', () => {
    const s = at(6);
    expect(view(course, s, s.wall).homecoming.available).toBe(false);
  });
});

describe('the souvenir bonus (AC4)', () => {
  it('is in BALANCE: +10% production per souvenir ever earned', () => {
    expect(BALANCE.prestige.homecoming.everEarnedBonus).toBe(0.1);
  });

  it('multiplies the stamps bonus, counting souvenirs ever earned, spent or not', () => {
    const s = at(0, { stampsEarned: 2 });
    const spent = {
      ...s,
      layers: { ...s.layers, homecoming: { ...s.layers.homecoming, held: 0, earned: 3 } },
    };
    expect(globalMultiplier(spent)).toBeCloseTo(1.2 * 1.3, 12);
  });
});
