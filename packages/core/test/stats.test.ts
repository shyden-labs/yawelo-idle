import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/balance';
import { DAY_MS, HOUR_MS, wallMs, type WallMs } from '../src/clock';
import type { EventType, GameEvent } from '../src/events';
import { insightFor, newWordMemory } from '../src/memory';
import { apply } from '../src/log';
import { Num, type NumTuple } from '../src/num';
import { rateAt, understandingNow } from '../src/production';
import { route } from '../src/route';
import { advance } from '../src/sim';
import { initialState, withSail, type GameState } from '../src/state';
import { initialStats, type Stats } from '../src/stats';
import { encounterPrice } from '../src/upgrades';
import { pickUpCost } from '../src/words';
import {
  before,
  course,
  firstWord,
  MINUTE_MS,
  regionTwoStart,
  rich,
  scenario,
  START,
  TYPES,
} from './log-laws';

/**
 * The lifetime counters (parent §4.8, #300): each moves on the event that
 * should move it and on no other type, holds the exact amount, and is the
 * same however the time between events is cut.
 */

type Fields = { readonly type: EventType } & Readonly<Record<string, unknown>>;

/** `state` after `fields`, sent `after` ms later at the next seq. */
function sent(state: GameState, fields: Fields, after = 0): GameState {
  const event = {
    ...fields,
    seq: state.seq + 1,
    wallMs: wallMs(state.wall + after),
  } as unknown as GameEvent;
  const result = apply(course(), state, event);
  if (!result.ok) {
    throw new Error(`${event.type}: ${JSON.stringify(result.rejection)}`);
  }
  return result.state;
}

const num = (n: number): NumTuple => Num.toTuple(Num.from(n));

const firstEncounter = (region = 0) => {
  const encounter = course().regions[region]?.encounters[0];
  if (encounter === undefined) throw new Error('no encounter');
  return encounter;
};

/** The types, in the scenario's order, whose event changed `field`. */
function movedBy(field: keyof Stats): readonly EventType[] {
  const c = course();
  return scenario(c).flatMap((event, index) => {
    // A resume at the event's own time first, so the event alone is judged.
    const settled = sent(
      before(c, index),
      { type: 'resume' },
      event.wallMs - before(c, index).wall,
    );
    const after = sent(settled, { ...event });
    const same =
      JSON.stringify(after.stats[field]) ===
      JSON.stringify(settled.stats[field]);
    return same ? [] : [event.type];
  });
}

/** Which event types move each counter when no time passes. */
const MOVES: Readonly<Record<keyof Stats, readonly EventType[]>> = {
  startedAt: [],
  opens: ['resume'],
  weeksPlayed: [],
  lastWeek: [],
  earned: ['listen'],
  earnedAtEvent: ['listen'],
  earnedAway: [],
  listens: ['listen'],
  // A new word is worth nothing until reviewed, and the node's roots are not.
  peakRate: ['buyEncounter', 'answerReview'],
  spentOnEncounters: ['buyEncounter'],
  spentOnWords: ['pickUpWord'],
  insightEarned: ['answerReview'],
  insightSpent: ['buyUpgrade', 'buyGrammarNode'],
  boughtByPlayer: ['buyEncounter'],
  boughtByPemandu: [],
  reviews: ['answerReview'],
  responseMs: ['answerReview'],
  masteryReviews: [],
  practice: ['answerPractice'],
  rankAt: ['answerReview'],
  journeysStarted: ['startJourney'],
  repeatCards: [],
  pemanduOnMs: [],
  reachedAt: ['setSail'],
  finaleAt: [],
};
const COUNTERS = Object.keys(MOVES) as (keyof Stats)[];

describe('each counter moves on its own events and no other (AC4)', () => {
  it('the scenario sends every event type there is', () => {
    expect(scenario(course()).map((event) => event.type)).toEqual(TYPES);
  });

  it('the table names every counter', () => {
    expect([...COUNTERS].sort()).toEqual(Object.keys(initialStats()).sort());
  });

  it.each(COUNTERS)('%s', (field) => {
    expect(movedBy(field)).toEqual(MOVES[field]);
  });
});

describe('the course', () => {
  const fresh = () => initialState(START, 1);

  it('starts at its first event, and later ones leave that alone', () => {
    const first = sent(fresh(), { type: 'listen' }, MINUTE_MS);
    const later = sent(first, { type: 'resume' }, DAY_MS);
    expect([fresh(), first, later].map((s) => s.stats.startedAt)).toEqual([
      null,
      START + MINUTE_MS,
      START + MINUTE_MS,
    ]);
  });

  it('has been at its first destination since its first event', () => {
    const first = sent(fresh(), { type: 'resume' }, MINUTE_MS);
    const id = route(course())[0]?.destination.id ?? '';
    expect(first.stats.reachedAt).toEqual({ [id]: START + MINUTE_MS });
  });

  /** Weeks counted after opening at each wall time in turn. */
  const weeks = (...times: readonly number[]): number =>
    times.reduce(
      (state, time) => sent(state, { type: 'resume' }, time - state.wall),
      initialState(wallMs(times[0] ?? 0), 1),
    ).stats.weeksPlayed;

  // 2027-01-04 is a Monday.
  const MONDAY = Date.UTC(2027, 0, 4);

  it.each([
    ['one open', 1, [MONDAY]],
    ['two opens in one week', 1, [MONDAY, MONDAY + 7 * DAY_MS - 1]],
    ['Sunday’s last ms, then Monday', 2, [MONDAY - 1, MONDAY]],
    ['a month away between opens', 2, [MONDAY, MONDAY + 30 * DAY_MS]],
  ])('weeks played: %s counts %i', (_name, count, times) => {
    expect(weeks(...times)).toBe(count);
  });

  it('an event other than an open starts no week', () => {
    expect(sent(fresh(), { type: 'listen' }).stats.weeksPlayed).toBe(0);
  });
});

describe('Understanding', () => {
  /** One of the first Encounter owned, no currency, nothing counted. */
  const producing = (): GameState => ({
    ...initialState(START, 1),
    owned: { [firstEncounter().id]: 10 },
  });

  it('earned: what was produced, however many events cut the time', () => {
    const c = course();
    const held = understandingNow(
      c,
      advance(c, producing(), wallMs(START + 3 * HOUR_MS)).state,
    );
    const cut = [1, 2, 3].reduce(
      (state) => sent(state, { type: 'resume' }, HOUR_MS),
      producing(),
    );
    expect(Num.toNumber(Num.fromTuple(cut.stats.earnedAtEvent))).toBe(
      Num.toNumber(held),
    );
    expect(Num.toNumber(held)).toBeGreaterThan(0);
  });

  it('earned: spending takes nothing off it', () => {
    const c = course();
    const rest = sent(producing(), { type: 'resume' }, 20 * HOUR_MS);
    const held = understandingNow(c, rest);
    const bought = sent(rest, {
      type: 'buyEncounter',
      id: firstEncounter().id,
      count: 1,
    });
    expect(bought.stats.earned).toEqual(Num.toTuple(held));
  });

  it('away: only what the resume closes, not what is earned while playing', () => {
    const open = sent(producing(), { type: 'resume' }, HOUR_MS);
    const played = sent(open, { type: 'listen' }, HOUR_MS);
    expect(open.stats.earnedAway).toEqual(open.stats.earnedAtEvent);
    expect(played.stats.earnedAway).toEqual(open.stats.earnedAway);
    expect(Num.toNumber(Num.fromTuple(open.stats.earnedAway))).toBeGreaterThan(
      0,
    );
  });

  it('away: no more than the offline cap credits', () => {
    const capped = sent(producing(), { type: 'resume' }, BALANCE.offline.capMs);
    const longer = sent(producing(), { type: 'resume' }, 90 * DAY_MS);
    expect(longer.stats.earnedAway).toEqual(capped.stats.earnedAway);
  });

  it('a Listen tap counts once and earns what it gives', () => {
    const { stats } = sent(initialState(START, 1), { type: 'listen' });
    expect([stats.listens, stats.earned]).toEqual([
      1,
      num(BALANCE.listen.understandingPerTap),
    ]);
  });

  it('a sail keeps every counter, and its starting grant earns nothing', () => {
    const c = course();
    const last = before(c, TYPES.length - 1);
    const ready = sent(last, { type: 'resume' }, MINUTE_MS);
    const sailed = sent(ready, { type: 'setSail' });
    expect(sailed.stats.earned).toEqual(ready.stats.earnedAtEvent);
    expect(sailed.stats.boughtByPlayer).toEqual(ready.stats.boughtByPlayer);
  });

  it('spent: the price of each Encounter and each word', () => {
    const c = course();
    const start = rich(c);
    const encounter = firstEncounter();
    const bought = sent(start, {
      type: 'buyEncounter',
      id: encounter.id,
      count: 4,
    });
    expect(bought.stats.spentOnEncounters).toEqual(
      Num.toTuple(encounterPrice(start, encounter, 4)),
    );
    const picked = sent(start, { type: 'pickUpWord' });
    expect(picked.stats.spentOnWords).toEqual(
      Num.toTuple(pickUpCost(Object.keys(start.words).length)),
    );
  });

  it('peak rate: the highest held, kept through the sail that ends it', () => {
    const c = course();
    const ready = before(c, TYPES.length - 1);
    const peak = rateAt(c, ready, ready.sim);
    const sailed = sent(ready, { type: 'setSail' });
    expect(Num.toNumber(rateAt(c, sailed, sailed.sim))).toBe(0);
    expect(
      Num.cmp(Num.fromTuple(sailed.stats.peakRate), peak),
    ).toBeGreaterThanOrEqual(0);
  });
});

describe('Encounters bought', () => {
  it('by the player: added up per Encounter', () => {
    const id = firstEncounter().id;
    const other = firstEncounter(1).id;
    const buy = (state: GameState, which: string, count: number) =>
      sent(state, { type: 'buyEncounter', id: which, count });
    const state = buy(buy(buy(rich(course()), id, 2), other, 1), id, 3);
    expect(state.stats.boughtByPlayer).toEqual({ [id]: 5, [other]: 1 });
    expect(state.stats.boughtByPemandu).toEqual({});
  });

  /** Pemandu on from `START`, with Understanding for a few purchases. */
  const guided = (): GameState => {
    const start = rich(course());
    return sent(
      {
        ...start,
        anchor: { ...start.anchor, understanding: num(500) },
      },
      { type: 'setAutomation', enabled: true, intervalMs: 10_000 },
    );
  };

  it('by Pemandu: what it owns more, what it paid and how long it was on', () => {
    const start = guided();
    const { stats, owned, runSpent } = sent(
      start,
      { type: 'resume' },
      MINUTE_MS,
    );
    expect(Object.keys(owned).length).toBeGreaterThan(0);
    expect(stats.boughtByPemandu).toEqual(owned);
    expect(stats.boughtByPlayer).toEqual({});
    expect(stats.spentOnEncounters).toEqual(runSpent);
  });

  it('time on: until it is switched off, and not after', () => {
    const off = sent(
      guided(),
      { type: 'setAutomation', enabled: false, intervalMs: 10_000 },
      7 * MINUTE_MS,
    );
    const later = sent(off, { type: 'listen' }, HOUR_MS);
    expect([off.stats.pemanduOnMs, later.stats.pemanduOnMs]).toEqual([
      7 * MINUTE_MS,
      7 * MINUTE_MS,
    ]);
  });

  it('advancing first and then applying counts the same', () => {
    const c = course();
    const start = guided();
    const event: GameEvent = {
      type: 'resume',
      seq: start.seq + 1,
      wallMs: wallMs(start.wall + HOUR_MS),
    };
    const half = advance(c, start, wallMs(start.wall + HOUR_MS / 2)).state;
    expect(apply(c, half, event)).toEqual(apply(c, start, event));
  });
});

describe('reviews, practice and Insight', () => {
  const answer = (
    state: GameState,
    correct: boolean,
    promptType = 'typed',
  ): GameState =>
    sent(state, {
      type: 'answerReview',
      itemId: firstWord(course()),
      correct,
      latencyMs: 1500,
      promptType,
    });

  it('counts each prompt type apart, right and wrong, and the time taken', () => {
    const right = answer(rich(course()), true, 'typed');
    const wrong = answer(rich(course()), false, 'tiles');
    const none = { answered: 0, correct: 0 };
    expect([right.stats.reviews, right.stats.responseMs]).toEqual([
      { choice: none, typed: { answered: 1, correct: 1 }, tiles: none },
      num(1500),
    ]);
    expect(wrong.stats.reviews).toEqual({
      choice: none,
      typed: none,
      tiles: { answered: 1, correct: 0 },
    });
  });

  it('Insight earned: by the rank asked at, and nothing for a wrong answer', () => {
    const state = rich(course());
    expect(answer(state, true).stats.insightEarned).toEqual(
      num(insightFor('heard')),
    );
    expect(answer(state, false).stats.insightEarned).toEqual(num(0));
  });

  it.each([
    [true, { answered: 1, correct: 1 }],
    [false, { answered: 1, correct: 0 }],
  ])('practice answered %s', (correct, tally) => {
    const state = rich(course());
    const { stats } = sent(state, {
      type: 'answerPractice',
      itemId: firstWord(course()),
      correct,
    });
    expect(stats.practice).toEqual(tally);
    expect(stats.reviews).toEqual(state.stats.reviews);
  });

  /** The first word, Fluent and due, its next right answer enough to master it. */
  const almostMastered = (): GameState => {
    const state = rich(course());
    const fresh = newWordMemory(START);
    return {
      ...state,
      words: {
        ...state.words,
        [firstWord(course())]: {
          rank: 'fluent',
          card: {
            ...fresh.card,
            stability: 60,
            stabilityFast: 5,
            difficulty: 5,
            scheduledDays: 60,
            reps: 8,
            state: 2,
            scheduleStatus: 'review',
            lastReview: START - 60 * DAY_MS,
          },
        },
      },
    };
  };

  it('a right answer that leaves its word Mastered is a Mastery review', () => {
    const state = answer(almostMastered(), true);
    expect(state.words[firstWord(course())]?.rank).toBe('mastered');
    expect(state.stats.masteryReviews).toBe(1);
  });

  it('a wrong one is not', () => {
    expect(answer(almostMastered(), false).stats.masteryReviews).toBe(0);
  });

  it('a word that climbs to Mastered reaches every rank on the way, once', () => {
    const at = (state: GameState): Stats['rankAt'] => state.stats.rankAt;
    const first = answer(almostMastered(), true);
    const reached: WallMs = START;
    expect(at(first)).toEqual({
      recognised: reached,
      recalled: reached,
      fluent: reached,
      mastered: reached,
    });
    const other = Object.keys(first.words)[1] ?? '';
    const later = sent(
      first,
      {
        type: 'answerReview',
        itemId: other,
        correct: true,
        latencyMs: 1,
        promptType: 'choice',
      },
      HOUR_MS,
    );
    expect(at(later)).toEqual(at(first));
  });
});

describe('Journeys and the voyage', () => {
  it('a card already held is a repeat, and what it pays is earned', () => {
    const c = course();
    const start = sent(
      { ...rich(c), owned: { [firstEncounter().id]: 10 } },
      { type: 'startJourney', slot: 0, durationId: '2h' },
    );
    const card = start.journeys[0]?.cardId ?? '';
    const back = sent(
      {
        ...start,
        cards: [card],
        anchor: { ...start.anchor, understanding: num(0) },
      },
      { type: 'resume' },
      2 * HOUR_MS,
    );
    const { stats, anchor } = sent(back, { type: 'collectJourney', slot: 0 });
    expect(stats.journeysStarted).toEqual({
      ...initialStats().journeysStarted,
      '2h': 1,
    });
    expect(stats.repeatCards).toBe(1);
    expect(stats.insightEarned).toEqual(
      num(BALANCE.journeys.duplicateInsight[1] ?? 0),
    );
    // Nothing was spent, so all that is held was earned.
    expect(stats.earned).toEqual(anchor.understanding);
  });

  it('a new destination is stamped with its wall time; the first homecoming stamps the finale (#1368)', () => {
    const c = course();
    const stops = route(c);
    const last = stops.length - 1;
    const here = before(c, TYPES.length - 1);
    const sailed = sent(here, { type: 'setSail' }, MINUTE_MS);
    const next = stops[regionTwoStart(c) + 1]?.destination.id ?? '';
    expect(sailed.stats.reachedAt[next]).toBe(here.wall + MINUTE_MS);
    expect(sailed.stats.finaleAt).toBeNull();

    // At the last destination, with its words held, the homecoming is the finale.
    const lexicon = stops[last]?.destination.lexicon ?? [];
    const atEnd: GameState = withSail(
      {
        ...sailed,
        playableRegions: c.regions.length,
        anchor: { ...sailed.anchor, understanding: num(1e300) },
        words: Object.fromEntries(
          lexicon.map((item) => [item.id, newWordMemory(START)]),
        ),
      },
      { own: { destination: last, reached: last } },
    );
    const ended = sent(atEnd, { type: 'comeHome' }, MINUTE_MS);
    expect(ended.stats.finaleAt).toBe(sailed.wall + MINUTE_MS);
    expect(ended.stats.reachedAt).toEqual(sailed.stats.reachedAt);
  });
});
