import { describe, expect, it } from 'vitest';
import { wallMs } from '../src/clock';
import type { GameEvent } from '../src/events';
import { apply } from '../src/log';
import { newWordMemory, RANKS } from '../src/memory';
import { Num } from '../src/num';
import { route } from '../src/route';
import { initialState, withSail, type GameState } from '../src/state';
import {
  cardsHeld,
  placesVisited,
  STAT_GROUPS,
  statsView,
  wordsByRank,
  type Stat,
  type StatId,
} from '../src/stats-view';
import { upgradeCatalogue } from '../src/upgrades';
import { view } from '../src/view';
import {
  before,
  course,
  firstWord,
  MINUTE_MS,
  regionTwoStart,
  rich,
  START,
  TYPES,
} from './log-laws';

/**
 * The stats a screen reads (#300 AC7, AC8): every stat has its row from the
 * start, locked and without a value until the player meets what it is about.
 */

const fresh = (): GameState => initialState(START, 1);
const rows = (state: GameState): readonly Stat[] => statsView(course(), state);

/** The row of `id` (and `item`), which must exist. */
function row(state: GameState, id: StatId, item?: string): Stat {
  const found = rows(state).filter((r) => r.id === id && r.item === item);
  const [only] = found;
  if (only === undefined || found.length !== 1) {
    throw new Error(`${String(found.length)} rows ${id} ${item ?? ''}`);
  }
  return only;
}

/** A row's value as a plain number, or 'locked'. */
function shown(state: GameState, id: StatId, item?: string): number | string {
  const found = row(state, id, item);
  if (found.locked) return 'locked';
  const { value } = found.value;
  return typeof value === 'number' ? value : Num.toNumber(value);
}

const key = (stat: Stat): string =>
  stat.item === undefined ? stat.id : `${stat.id} ${stat.item}`;
const unlocked = (state: GameState): readonly string[] =>
  rows(state)
    .filter((stat) => !stat.locked)
    .map(key);

/** The scenario's state after every event but its sail: most things met. */
const late = (): GameState => before(course(), TYPES.length - 1);

/** Every item of regions 2 and 3: Encounters, destinations, grammar nodes. */
function laterItems(): readonly string[] {
  return course()
    .regions.slice(1)
    .flatMap(({ encounters, destinations, grammarNodes }) =>
      [...encounters, ...destinations, ...grammarNodes].map(({ id }) => id),
    );
}

describe('the rows', () => {
  it('every stat there is has a row, in the groups’ order', () => {
    const ids = rows(fresh()).map(({ group, id }) => `${group} ${id}`);
    expect([...new Set(ids)]).toEqual(
      Object.entries(STAT_GROUPS).flatMap(([group, each]) =>
        each.map((id) => `${group} ${id}`),
      ),
    );
  });

  it('are the same rows however far the player is', () => {
    expect(rows(late()).map(key)).toEqual(rows(fresh()).map(key));
  });

  it('no two are the same', () => {
    const keys = rows(fresh()).map(key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('`view` carries them, at the time asked for', () => {
    const c = course();
    // Little held, so what a minute produces is not lost beside it.
    const { anchor, ...rest } = late();
    const state: GameState = {
      ...rest,
      anchor: { ...anchor, understanding: Num.toTuple(Num.from(0)) },
    };
    const later = wallMs(state.wall + MINUTE_MS);
    const { stats } = view(c, state, later);
    expect(stats.map(key)).toEqual(rows(state).map(key));
    const earned = stats.find(({ id }) => id === 'earned');
    const value =
      earned?.locked === false && earned.value.kind === 'amount'
        ? Num.toNumber(earned.value.value)
        : 0;
    expect(value).toBeGreaterThan(Number(shown(state, 'earned')));
  });
});

describe('what a new game shows', () => {
  it('only the course and the Understanding it starts with', () => {
    expect(unlocked(fresh())).toEqual([
      'opens',
      'weeksPlayed',
      'earned',
      'earnedAway',
      'listens',
      'earnedByListening',
      'peakRate',
    ]);
  });

  it('a locked row carries no value', () => {
    const locked = rows(fresh()).filter((stat) => stat.locked);
    expect(locked.filter((stat) => 'value' in stat)).toEqual([]);
    expect(locked.length).toBeGreaterThan(100);
  });

  it('every row about regions 2 and 3 is locked', () => {
    const later = laterItems();
    const about = rows(fresh()).filter(
      ({ item }) => item !== undefined && later.includes(item),
    );
    expect([...new Set(about.map(({ item }) => item))].sort()).toEqual(
      [...later].sort(),
    );
    expect(about.filter(({ locked }) => !locked)).toEqual([]);
  });
});

/** `state` after `fields` at its own time. */
function after(
  state: GameState,
  fields: Readonly<Record<string, unknown>>,
): GameState {
  const event = {
    ...fields,
    seq: state.seq + 1,
    wallMs: state.wall,
  } as unknown as GameEvent;
  const result = apply(course(), state, event);
  if (!result.ok) throw new Error(JSON.stringify(result.rejection));
  return result.state;
}

describe('a row unlocks on the event that reveals it', () => {
  /** The rows `fields` unlocks from `state`. */
  const unlocks = (
    state: GameState,
    fields: Readonly<Record<string, unknown>>,
  ): readonly string[] => {
    const had = new Set(unlocked(state));
    return unlocked(after(state, fields)).filter((each) => !had.has(each));
  };
  const withUnderstanding = (amount: number): GameState => ({
    ...fresh(),
    anchor: {
      ...fresh().anchor,
      understanding: Num.toTuple(Num.from(amount)),
    },
  });

  it('the first event: when the course started', () => {
    expect(unlocks(fresh(), { type: 'resume' })).toEqual(['startedAt']);
  });

  it('the first word: the words held, what was spent on them, and practice', () => {
    const started = after(withUnderstanding(1e6), { type: 'resume' });
    expect(unlocks(started, { type: 'pickUpWord' })).toEqual([
      'spentOnWords',
      'wordsHeld',
      'wordsAtRank heard',
      'practiceAnswered',
      'practiceCorrect',
    ]);
  });

  it('a sail into region 2: its Encounters and its first destination', () => {
    const c = course();
    const stops = route(c);
    const first = regionTwoStart(c);
    const lexicon = stops[first - 1]?.destination.lexicon ?? [];
    const ready: GameState = withSail(
      {
        ...after(withUnderstanding(1e300), { type: 'resume' }),
        words: Object.fromEntries(
          lexicon.map((item) => [item.id, newWordMemory(START)]),
        ),
      },
      { earned: 1, own: { destination: first - 1, reached: first - 1 } },
    );
    const revealed = unlocks(ready, { type: 'setSail' });
    const region = c.regions[1];
    const destination = stops[first]?.destination.id ?? '';
    expect(revealed).toEqual(
      expect.arrayContaining([
        ...(region?.encounters ?? []).map(({ id }) => `boughtByPlayer ${id}`),
        `reachedAt ${destination}`,
      ]),
    );
    const third = (c.regions[2]?.encounters ?? []).map(({ id }) => id);
    expect(third.length).toBeGreaterThan(0);
    expect(
      revealed.filter((each) => third.some((id) => each.endsWith(id))),
    ).toEqual([]);
  });

  it('each later stop: its own rows, and its region’s at the first one', () => {
    const c = course();
    const later = laterItems();
    const stops = route(c);
    const revealed = stops.slice(regionTwoStart(c)).map((stop, offset) => {
      const from = regionTwoStart(c) + offset - 1;
      const lexicon = stops[from]?.destination.lexicon ?? [];
      const ready: GameState = withSail(
        {
          ...after(withUnderstanding(1e300), { type: 'resume' }),
          words: Object.fromEntries(
            lexicon.map((item) => [item.id, newWordMemory(START)]),
          ),
        },
        { earned: from, own: { destination: from, reached: from } },
      );
      const had = new Set(unlocked(ready));
      const items = rows(after(ready, { type: 'setSail' }))
        .filter((stat) => !stat.locked && !had.has(key(stat)))
        .flatMap(({ item }) => (item === undefined ? [] : [item]))
        .filter((item) => later.includes(item));
      return { stop: stop.destination.id, items: [...new Set(items)].sort() };
    });
    expect(revealed).toEqual(
      c.regions.slice(1).flatMap(({ destinations, encounters, grammarNodes }) =>
        destinations.map(({ id }, index) => ({
          stop: id,
          items: [
            id,
            ...(index === 0 ? [...encounters, ...grammarNodes] : []).map(
              (each) => each.id,
            ),
          ].sort(),
        })),
      ),
    );
    expect(revealed.flatMap(({ items }) => items).sort()).toEqual(
      [...later].sort(),
    );
  });
});

describe('what the rows show', () => {
  it('the counters, read from where each is kept', () => {
    const state = late();
    const { stats } = state;
    const amount = (tuple: readonly [number, number]): number =>
      Num.toNumber(Num.fromTuple(tuple));
    const encounter = course().regions[0]?.encounters[0]?.id ?? '';
    const node = course().regions[0]?.grammarNodes[0]?.id ?? '';
    expect({
      startedAt: shown(state, 'startedAt'),
      opens: shown(state, 'opens'),
      weeks: shown(state, 'weeksPlayed'),
      listens: shown(state, 'listens'),
      byListening: shown(state, 'earnedByListening'),
      peak: shown(state, 'peakRate'),
      onEncounters: shown(state, 'spentOnEncounters'),
      insightEarned: shown(state, 'insightEarned'),
      insightSpent: shown(state, 'insightSpent'),
      bought: shown(state, 'boughtByPlayer', encounter),
      byPemandu: shown(state, 'boughtByPemandu', encounter),
      words: shown(state, 'wordsHeld'),
      lapses: shown(state, 'lapses'),
      answered: shown(state, 'reviewsAnswered'),
      correct: shown(state, 'reviewsCorrect'),
      choice: shown(state, 'answeredByPrompt', 'choice'),
      rightChoice: shown(state, 'correctByPrompt', 'choice'),
      response: shown(state, 'responseMs'),
      mastery: shown(state, 'masteryReviews'),
      practised: shown(state, 'practiceAnswered'),
      rightPractice: shown(state, 'practiceCorrect'),
      started: shown(state, 'journeysStarted', '2h'),
      collected: shown(state, 'journeysCollected'),
      cards: shown(state, 'newCards'),
      repeats: shown(state, 'repeatCards'),
      node: shown(state, 'grammarNodes', node),
      level: shown(state, 'upgradeLevels', 'offlineCap'),
      places: shown(state, 'placesVisited'),
      stamps: shown(state, 'stampsEarned'),
      finale: shown(state, 'finaleAt'),
    }).toEqual({
      startedAt: stats.startedAt,
      opens: 1,
      weeks: 1,
      listens: 1,
      byListening: 0.25,
      peak: amount(stats.peakRate),
      onEncounters: amount(stats.spentOnEncounters),
      insightEarned: amount(stats.insightEarned),
      insightSpent: amount(stats.insightSpent),
      bought: 3,
      byPemandu: 0,
      words: Object.keys(state.words).length,
      lapses: 0,
      answered: 1,
      correct: 1,
      choice: 1,
      rightChoice: 1,
      response: amount(stats.responseMs),
      mastery: 0,
      practised: 1,
      rightPractice: 1,
      started: 1,
      collected: 1,
      cards: 1,
      repeats: 0,
      node: 1,
      level: 1,
      places: regionTwoStart(course()) + 1,
      stamps: 1000,
      finale: 'locked',
    });
  });

  it('what Pemandu bought is added up over the Encounters', () => {
    const state = late();
    const bought: GameState = {
      ...state,
      stats: { ...state.stats, boughtByPemandu: { a: 2, b: 5 } },
    };
    expect(shown(bought, 'pemanduPurchases')).toBe(7);
  });

  it('the time Pemandu has been on runs while it is on', () => {
    const state = late();
    const later: GameState = { ...state, sim: (state.sim + 5000) as never };
    expect(
      Number(shown(later, 'pemanduOnMs')) - Number(shown(state, 'pemanduOnMs')),
    ).toBe(5000);
  });

  it('a destination shows how long the one before it took', () => {
    const [first, second, third] = route(course()).map(
      ({ destination }) => destination.id,
    );
    const state: GameState = withSail(
      {
        ...fresh(),
        stats: {
          ...fresh().stats,
          reachedAt: {
            [first ?? '']: START,
            [second ?? '']: wallMs(START + 90_000),
          },
        },
      },
      { own: { destination: 1, reached: 1 } },
    );
    expect(shown(state, 'sincePrevious', second)).toBe(90_000);
    expect(shown(state, 'reachedAt', first)).toBe(START);
    expect(shown(state, 'sincePrevious', third)).toBe('locked');
    expect(() => row(state, 'sincePrevious', first)).toThrow('0 rows');
  });

  it('a destination reached before the counters began stays locked', () => {
    const id = route(course())[1]?.destination.id;
    const state: GameState = withSail(fresh(), {
      own: { destination: 1, reached: 1 },
    });
    expect(shown(state, 'reachedAt', id)).toBe('locked');
  });

  it('voyages (homecomings) show once the finale is reached, and not before (#1368)', () => {
    const base = late();
    const played: GameState = {
      ...base,
      layers: {
        ...base.layers,
        homecoming: { ...base.layers.homecoming, timesDone: 3 },
      },
    };
    expect(shown(played, 'voyages')).toBe('locked');
    expect(shown(withSail(played, { own: { finale: true } }), 'voyages')).toBe(
      3,
    );
  });

  it('every upgrade of the catalogue has its row, stamp ones after a stamp', () => {
    const state = rich(course());
    const catalogue = upgradeCatalogue(course());
    const states = [state, withSail(state, { earned: 0 })].map((each) =>
      catalogue.map(({ id }) => shown(each, 'upgradeLevels', id)),
    );
    expect(states).toEqual([
      catalogue.map(() => 0),
      catalogue.map(({ currency }) => (currency === 'stamps' ? 'locked' : 0)),
    ]);
  });
});

describe('the figures other screens show too (AC8)', () => {
  it('words by rank', () => {
    const state = rich(course());
    const held = Object.keys(state.words).length;
    const raised: GameState = {
      ...state,
      words: {
        ...state.words,
        [firstWord(course())]: { ...newWordMemory(START), rank: 'fluent' },
      },
    };
    expect(wordsByRank(raised)).toEqual({
      heard: held - 1,
      recognised: 0,
      recalled: 0,
      fluent: 1,
      mastered: 0,
    });
    expect(Object.keys(wordsByRank(raised))).toEqual([...RANKS]);
  });

  it('places visited: the one the player started at counts', () => {
    expect([placesVisited(fresh()), placesVisited(late())]).toEqual([
      1,
      regionTwoStart(course()) + 1,
    ]);
  });

  it('culture cards', () => {
    expect(cardsHeld({ ...fresh(), cards: ['a', 'b'] })).toBe(2);
  });
});
