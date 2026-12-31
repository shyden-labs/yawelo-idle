import { withSail, type GameState, type Rank } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import {
  compareProgress,
  progressScore,
  type ProgressScore,
} from '../src/progress.ts';
import { newGame, played } from './states.ts';

/**
 * The progress score that settles a conflict between two devices' saves
 * (#167 AC1; spec §6.6). It reads only what a player has achieved and never
 * a clock (AC4): a sail's finale, the furthest destination reached, every
 * stamp ever earned, the words held by rank and the culture cards. Parts are
 * compared in that order; a tie on all of them goes to the state that has
 * accepted more events, and a tie on that too is 0: the save already
 * current stays current.
 */

/** A word entry the schema accepts, at `rank`. */
function wordAt(rank: Rank): GameState['words'][string] {
  const entry = Object.values(played().words)[0];
  if (entry === undefined) throw new Error('the played state holds no word');
  return { ...entry, rank };
}

const withWords = (state: GameState, ranks: readonly Rank[]): GameState => ({
  ...state,
  words: Object.fromEntries(
    ranks.map((rank, index) => [`word-${String(index)}`, wordAt(rank)]),
  ),
});

/** `state` one ahead in `part` alone. */
const AHEAD: Record<keyof ProgressScore, (state: GameState) => GameState> = {
  finale: (state) => withSail(state, { own: { finale: true } }),
  reached: (state) =>
    withSail(state, { own: { reached: state.layers.sail.own.reached + 1 } }),
  stampsEarned: (state) =>
    withSail(state, { earned: state.layers.sail.earned + 1 }),
  wordRanks: (state) => ({
    ...state,
    words: {
      ...state.words,
      [`word-${String(Object.keys(state.words).length)}`]: wordAt('heard'),
    },
  }),
  cards: (state) => ({ ...state, cards: [...state.cards, 'card-extra'] }),
};

const PARTS = Object.keys(AHEAD) as (keyof ProgressScore)[];

/** Every pair of parts, the first compared before the second. */
const EARLIER_LATER = PARTS.flatMap((earlier, i) =>
  PARTS.slice(i + 1).map((later) => [earlier, later] as const),
);

describe('the progress score (#167 AC1)', () => {
  it('scores a new game zero in every part', () => {
    expect(progressScore(newGame())).toEqual({
      finale: 0,
      reached: 0,
      stampsEarned: 0,
      wordRanks: 0,
      cards: 0,
    });
  });

  it.each([
    ['heard', 1],
    ['recognised', 2],
    ['recalled', 3],
    ['fluent', 4],
    ['mastered', 5],
  ] as const)('counts a %s word as %d', (rank, points) => {
    expect(progressScore(withWords(newGame(), [rank])).wordRanks).toBe(points);
  });

  it('adds every word’s rank together', () => {
    expect(
      progressScore(withWords(newGame(), ['heard', 'fluent', 'mastered']))
        .wordRanks,
    ).toBe(10);
  });

  it('counts every stamp ever earned, so spending stamps loses nothing', () => {
    const earned = withSail(newGame(), { held: 9, earned: 9 });
    const spent = withSail(earned, { held: 0 });
    expect(compareProgress(earned, spent)).toBe(0);
  });

  it.each(PARTS)('prefers the state one ahead in %s alone', (part) => {
    const base = newGame();
    expect([
      compareProgress(AHEAD[part](base), base),
      compareProgress(base, AHEAD[part](base)),
    ]).toEqual([1, -1]);
  });

  it.each(EARLIER_LATER)(
    'prefers one ahead in %s to one ahead in %s and every part after it',
    (earlier, later) => {
      const base = newGame();
      const ahead = AHEAD[earlier](base);
      const laterParts = PARTS.slice(PARTS.indexOf(later));
      const behindButLater = laterParts.reduce(
        (state, part) => AHEAD[part](AHEAD[part](state)),
        base,
      );
      expect(compareProgress(ahead, behindButLater)).toBe(1);
    },
  );

  it('breaks a tie on every part by the events accepted', () => {
    const base = newGame();
    expect([
      compareProgress({ ...base, seq: 5 }, { ...base, seq: 4 }),
      compareProgress({ ...base, seq: 4 }, { ...base, seq: 5 }),
    ]).toEqual([1, -1]);
  });

  it('calls a tie on every part and on events 0', () => {
    expect(compareProgress(played(), played())).toBe(0);
  });

  it('never prefers a later clock (#167 AC4)', () => {
    const base = played();
    const later = {
      ...base,
      wall: (base.wall + 86_400_000) as GameState['wall'],
      sim: (base.sim + 86_400_000) as GameState['sim'],
      memorySince: (base.memorySince + 86_400_000) as GameState['memorySince'],
    };
    expect(compareProgress(later, base)).toBe(0);
  });

  it('prefers more progress even on an earlier clock (#167 AC4)', () => {
    const base = played();
    const earlier = {
      ...AHEAD.reached(base),
      wall: (base.wall - 86_400_000) as GameState['wall'],
    };
    expect(compareProgress(earlier, base)).toBe(1);
  });
});
