import { describe, expect, it } from 'vitest';
import { HOUR_MS, wallMs } from '../src/clock';
import type { Course } from '../src/course';
import { collectJourney, startJourney } from '../src/journeys';
import { Num } from '../src/num';
import { understandingNow } from '../src/production';
import {
  goalMet,
  runUnderstanding,
  sailGoal,
  setSail,
  stampGain,
  wordsHeld,
} from '../src/sail';
import { integrate } from '../src/sim';
import { view } from '../src/view';
import { withSail, type GameState } from '../src/state';
import {
  at,
  course,
  destination,
  goalU,
  goalWords,
  IDS,
  LAST,
  lexiconWords,
  n,
  ok,
  PLENTY_AT_6,
  refused,
  region,
  tuple,
} from './voyage-course';

/**
 * Set Sail (#31 AC1 to AC5): the goal, the stamps it pays, the preview, what
 * a sail resets and keeps, and the order destinations unlock in. The voyage
 * ends at the last destination with a homecoming (#1368, `homecoming.test.ts`),
 * which replaced M1's Mastery mode: a sail never goes back.
 */

describe('the goal (AC1)', () => {
  it('refuses a destination beyond the goal table, naming it', () => {
    const long: Course = {
      ...course,
      regions: [
        ...course.regions,
        { ...region(3), destinations: [destination(3, 0)] },
      ],
    };
    expect(() =>
      sailGoal(long, withSail(at(0), { own: { destination: 12 } })),
    ).toThrow(/destination 12 \(r3-d0\) has no goal in BALANCE\.sail\.goals/);
  });

  for (const i of IDS.keys())
    it(`destination ${String(i)} needs ${goalU(i).toExponential(2)} Understanding and ${String(goalWords(i))} words`, () => {
      const goal = sailGoal(course, at(i));
      expect(Num.toTuple(goal.understanding)).toEqual(tuple(goalU(i)));
      expect(goal.words).toBe(goalWords(i));
    });

  it('is met when both the Understanding and the words reach it exactly', () => {
    expect(goalMet(course, at(3))).toBe(true);
  });

  it('is not met one Understanding short', () => {
    expect(goalMet(course, at(3, { held: goalU(3) - 1 }))).toBe(false);
  });

  it('is not met one word short', () => {
    expect(goalMet(course, at(3, { words: goalWords(3) - 1 }))).toBe(false);
  });

  it('counts Understanding this run has spent, so buying never delays it', () => {
    const s = at(3, { held: 0, spent: goalU(3) });
    expect(Num.toTuple(runUnderstanding(course, s))).toEqual(tuple(goalU(3)));
    expect(goalMet(course, s)).toBe(true);
  });

  it('counts Understanding produced since the anchor', () => {
    // One Encounter at 1/s, raised a little by the held words' bonus, makes
    // at least 3,600 in an hour.
    const owning = {
      ...at(0, { held: goalU(0) - 3_600 }),
      owned: { e0: 1 },
    };
    const later = integrate(course, owning, HOUR_MS);
    expect(goalMet(course, owning)).toBe(false);
    expect(n(runUnderstanding(course, later))).toBeGreaterThanOrEqual(goalU(0));
    expect(goalMet(course, later)).toBe(true);
  });

  it("counts only the current destination's own words", () => {
    const s = {
      ...at(5, { words: 0 }),
      words: { ...lexiconWords(4, 30), ...lexiconWords(6, 30) },
    };
    expect(wordsHeld(course, s)).toBe(0);
    expect(goalMet(course, s)).toBe(false);
  });

  it('never needs a review: unreviewed words and no Insight still sail (D1)', () => {
    const s = at(0);
    const words = Object.values(s.words);
    expect(words.filter((w) => w.card.reps !== 0)).toEqual([]);
    expect(s.insight).toEqual([0, 0]);
    expect(ok(setSail(course, s)).layers.sail.own.destination).toBe(1);
  });

  it('refuses a sail one word short, the Understanding met', () => {
    expect(
      refused(setSail(course, at(2, { words: goalWords(2) - 1 }))),
    ).toEqual({
      kind: 'sailGoalUnmet',
      understanding: tuple(goalU(2)),
      goal: tuple(goalU(2)),
      words: goalWords(2) - 1,
      wordsGoal: goalWords(2),
    });
  });

  it('refuses a sail one Understanding short, the words met', () => {
    expect(
      refused(setSail(course, at(2, { held: goalU(2) - 1 }))),
    ).toMatchObject({ kind: 'sailGoalUnmet', words: goalWords(2) });
  });

  it('refuses a sail before the goal is met, saying how far off it is', () => {
    expect(refused(setSail(course, at(2, { held: 50, words: 3 })))).toEqual({
      kind: 'sailGoalUnmet',
      understanding: tuple(50),
      goal: tuple(goalU(2)),
      words: 3,
      wordsGoal: goalWords(2),
    });
  });
});

describe('the stamps a sail pays (AC2)', () => {
  it.each([
    [1, 3],
    [2, 4],
    [4, 6],
    [100, 30],
  ])('U_run = %s x goal pays floor(3 x sqrt) = %s stamps', (ratio, stamps) => {
    expect(stampGain(Num.from(goalU(2) * ratio), Num.from(goalU(2)))).toBe(
      stamps,
    );
    expect(
      ok(setSail(course, at(2, { held: goalU(2) * ratio }))).layers.sail.held,
    ).toBe(stamps);
  });

  it('adds to the stamps held and to those ever earned', () => {
    const s = withSail(at(2), { held: 1, earned: 5 });
    const after = ok(setSail(course, s));
    expect(after.layers.sail.held).toBe(4);
    expect(after.layers.sail.earned).toBe(8);
  });
});

describe('the preview (AC2, DN3)', () => {
  // Spent and held differ, and the levels add to more than the upgrades
  // owned, so a preview reading the wrong one is caught. Built per test, so
  // a throwing setup fails each test by name, never the file (#97).
  const before = (): GameState =>
    withSail(
      {
        ...at(2, { held: goalU(2) * 4, spent: 77 }),
        owned: { e0: 3 },
        cards: ['c0'],
        upgrades: { startingUnderstanding: 2, journeySlot2: 1 },
        grammar: ['g0', 'g1'],
      },
      { held: 2, earned: 2 },
    );
  // Computed per test, so a failing sail fails each test, not the file.
  const preview = () => view(course, before(), before().wall).sail;
  const after = () => ok(setSail(course, before()));

  it('names the destination and the next one', () => {
    expect(preview().destination).toBe('r0-d2');
    expect(preview().next).toBe('r0-d3');
    expect(preview().available).toBe(true);
  });

  it('shows the goal and the progress towards it', () => {
    expect(Num.toTuple(preview().goal.understanding)).toEqual(tuple(goalU(2)));
    expect(preview().goal.words).toBe(goalWords(2));
    expect(n(preview().progress.understanding)).toBe(
      n(runUnderstanding(course, before())),
    );
    expect(preview().progress.words).toBe(goalWords(2));
  });

  it('resets exactly the Encounters owned and the Understanding held', () => {
    expect(preview().resets.encounters).toEqual({ e0: 3 });
    expect(n(preview().resets.understanding)).toBe(
      n(understandingNow(course, before())),
    );
    expect(Object.keys(after().owned)).toEqual([]);
  });

  it('says what Understanding the next run starts with', () => {
    expect(preview().resets.startingUnderstanding).toBe(200);
    expect(n(understandingNow(course, after()))).toBe(200);
  });

  it('pays exactly the stamps the sail adds', () => {
    expect(preview().gains.stamps).toBe(6);
    expect(after().layers.sail.earned - before().layers.sail.earned).toBe(
      preview().gains.stamps,
    );
  });

  it('keeps exactly the words, cards, upgrades, grammar and stamps the state keeps', () => {
    expect(preview().keeps).toEqual({
      words: Object.keys(after().words).length,
      cards: after().cards.length,
      upgradeLevels: 3,
      grammarNodes: after().grammar.length,
      stamps: after().layers.sail.held,
    });
    expect(preview().keeps.stamps).toBe(8);
    expect(preview().keeps.grammarNodes).toBe(2);
  });

  it('is unavailable before the goal is met, and still shows the goal', () => {
    const short = at(2, { held: 10 });
    const p = view(course, short, short.wall).sail;
    expect(p.available).toBe(false);
    expect(Num.toTuple(p.goal.understanding)).toEqual(tuple(goalU(2)));
    expect(n(p.progress.understanding)).toBe(10);
  });

  it('after the finale names the next destination, as before it', () => {
    const s = at(6, { reached: LAST, finale: true });
    const p = view(course, s, s.wall).sail;
    expect(p.destination).toBe('r1-d2');
    expect(p.next).toBe('r1-d3');
    expect(p.available).toBe(true);
  });

  it('at the last destination names no next one and is unavailable: the voyage ends with a homecoming', () => {
    const p = view(course, at(LAST), at(LAST).wall).sail;
    expect(p.next).toBeUndefined();
    expect(p.available).toBe(false);
  });

  it("is taken at the view's own time, production included", () => {
    const s = { ...at(0, { held: goalU(0) - 100 }), owned: { e0: 1 } };
    expect(view(course, s, s.wall).sail.available).toBe(false);
    expect(view(course, s, wallMs(s.wall + HOUR_MS)).sail.available).toBe(true);
  });

  it('is unavailable when the next region is not playable', () => {
    const s = at(3, { playableRegions: 1 });
    const p = view(course, s, s.wall).sail;
    expect(goalMet(course, s)).toBe(true);
    expect(p.available).toBe(false);
  });
});

describe('a sail resets only Encounters and Understanding (AC3, DN3)', () => {
  // Built per test, so a throwing setup fails each test by name, never the
  // file (#97).
  const before = (): GameState =>
    withSail(
      {
        ...at(2, { held: goalU(2) * 4, spent: 77 }),
        owned: { e0: 3 },
        insight: tuple(12),
        upgrades: { journeySlot2: 1, startingUnderstanding: 2 },
        cards: ['c0'],
        tutorialJourneyUsed: true,
        grammar: ['g0'],
      },
      { held: 2, earned: 2 },
    );
  const out = () => ok(startJourney(course, before(), 0, '2h'));
  // Computed per test, so a failing sail fails each test, not the file.
  const after = () => ok(setSail(course, out()));

  /** The keys a sail is allowed to change: the reset, the gain and the position. */
  const CHANGED = [
    'anchor',
    'owned',
    'runSpent',
    // Set Sail's record: its stamps, times done, destination and furthest
    // reached; the test below checks that the rest of it is kept (#1367).
    'layers',
    // The lifetime counters, which stats.test.ts judges one by one (#300).
    'stats',
  ];

  it('changes nothing else: every other key is deep-equal', () => {
    // Read from the state itself, so a key added later is covered.
    const kept = Object.keys(out()).filter((k) => !CHANGED.includes(k));
    expect(kept.length).toBeGreaterThan(12);
    expect(
      Object.fromEntries(kept.map((k) => [k, after()[k as keyof GameState]])),
    ).toEqual(
      Object.fromEntries(kept.map((k) => [k, out()[k as keyof GameState]])),
    );
  });

  it("keeps the record's finale flag, and every other layer's record", () => {
    const { sail: before, ...othersBefore } = out().layers;
    const { sail: next, ...othersAfter } = after().layers;
    expect(next.own.finale).toBe(before.own.finale);
    expect(Object.keys(next.own).sort()).toEqual([
      'destination',
      'finale',
      'reached',
    ]);
    expect(othersAfter).toEqual(othersBefore);
  });

  it('keeps the words, their ranks and their FSRS memory', () => {
    expect(after().words).toEqual(out().words);
    expect(Object.keys(after().words)).toHaveLength(goalWords(2));
  });

  it('keeps the grammar nodes (#32 AC4)', () => {
    expect(after().grammar).toEqual(['g0']);
  });

  it('keeps the cards, upgrades and Insight', () => {
    expect(after().cards).toEqual(['c0']);
    expect(after().upgrades).toEqual(out().upgrades);
    expect(after().insight).toEqual(tuple(12));
  });

  it('owns no Encounters and holds only the starting grant, with nothing spent', () => {
    expect(Object.keys(after().owned)).toEqual([]);
    expect(after().anchor).toEqual({
      sim: out().sim,
      understanding: tuple(200),
    });
    expect(after().runSpent).toEqual([0, 0]);
  });

  it('keeps a Journey still out', () => {
    expect(out().journeys[0]).not.toBeNull();
    expect(after().journeys).toEqual(out().journeys);
  });

  it('a Journey out across a sail into the next region brings back the card it drew', () => {
    const away = ok(startJourney(course, at(3), 0, '2h'));
    expect(away.journeys[0]?.cardId).toBe('c0');
    const sailed = ok(setSail(course, away));
    expect(sailed.layers.sail.own.destination).toBe(4);
    const collected = ok(
      collectJourney(course, integrate(course, sailed, 2 * HOUR_MS), 0),
    );
    expect(collected.cards).toEqual(['c0']);
  });
});

describe('destinations unlock in order (AC4)', () => {
  for (const i of IDS.keys())
    if (i < LAST)
      it(`a sail from destination ${String(i)} goes to ${IDS[i + 1] ?? ''}`, () => {
        const after = ok(setSail(course, at(i)));
        expect(after.layers.sail.own.destination).toBe(i + 1);
        expect(after.layers.sail.own.reached).toBe(i + 1);
        expect(after.layers.sail.own.finale).toBe(false);
      });

  it('accepts the next destination named', () => {
    expect(
      ok(setSail(course, at(4), 'r1-d1')).layers.sail.own.destination,
    ).toBe(5);
  });

  it('refuses any other destination named before the finale', () => {
    expect(refused(setSail(course, at(4), 'r1-d2'))).toEqual({
      kind: 'sailTargetInvalid',
      to: 'r1-d2',
    });
    expect(refused(setSail(course, at(4), 'r0-d0'))).toEqual({
      kind: 'sailTargetInvalid',
      to: 'r0-d0',
    });
  });

  it('cannot sail into a region outside the playable ones', () => {
    expect(refused(setSail(course, at(3, { playableRegions: 1 })))).toEqual({
      kind: 'regionNotPlayable',
      destination: 'r1-d0',
      region: 1,
      playable: 1,
    });
  });

  it('sails within the playable regions', () => {
    expect(
      ok(setSail(course, at(3, { playableRegions: 2 }))).layers.sail.own
        .destination,
    ).toBe(4);
    expect(refused(setSail(course, at(7, { playableRegions: 2 })))).toEqual({
      kind: 'regionNotPlayable',
      destination: 'r2-d0',
      region: 2,
      playable: 2,
    });
  });

  it('refuses a sail on a course with no destinations', () => {
    const bare: Course = {
      ...course,
      regions: [{ ...region(0), destinations: [] }],
    };
    expect(refused(setSail(bare, at(0)))).toEqual({ kind: 'noDestination' });
  });
});

describe('the voyage ends at its last destination (#1368 AC6)', () => {
  it('refuses a sail from the last destination: the voyage ends with a homecoming', () => {
    expect(refused(setSail(course, at(LAST)))).toEqual({
      kind: 'noDestination',
    });
  });

  it('refuses a sail from the last destination naming a visited one: there is no replay', () => {
    expect(refused(setSail(course, at(LAST), 'r1-d2'))).toEqual({
      kind: 'noDestination',
    });
  });

  it('refuses a sail back to a visited destination after the finale, too', () => {
    const s = at(6, { reached: LAST, finale: true, held: PLENTY_AT_6 });
    expect(refused(setSail(course, s, 'r0-d1'))).toEqual({
      kind: 'sailTargetInvalid',
      to: 'r0-d1',
    });
  });

  it('after the finale a sail still goes on to the next destination', () => {
    const s = at(6, { reached: LAST, finale: true, held: PLENTY_AT_6 });
    const after = ok(setSail(course, s));
    expect(after.layers.sail.own.destination).toBe(7);
    expect(after.layers.sail.own.reached).toBe(LAST);
    expect(after.layers.sail.own.finale).toBe(true);
  });

  it.each([
    [0, 1],
    [1, 1.5],
    [2, 2.25],
    [3, 3.375],
  ])(
    'after %s homecomings every goal is its first x %s',
    (homecomings, factor) => {
      const s = at(6, { homecomings });
      expect(
        n(sailGoal(course, s).understanding) / (goalU(6) * factor),
      ).toBeCloseTo(1, 12);
      expect(sailGoal(course, s).words).toBe(goalWords(6));
    },
  );

  it('a later voyage pays stamps by its own, grown goal', () => {
    const s = at(6, { homecomings: 1, held: goalU(6) * 1.5 * 4 });
    expect(ok(setSail(course, s)).layers.sail.held).toBe(6);
  });
});

describe("each sail counts once in the layer's record (#1367 AC1)", () => {
  it('a sail to the next destination counts one more', () => {
    const s = at(2);
    expect(ok(setSail(course, s)).layers.sail.timesDone).toBe(
      s.layers.sail.timesDone + 1,
    );
  });
});
