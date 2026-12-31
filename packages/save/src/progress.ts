/**
 * How much a save has progressed (#167 AC1; spec §6.6): when two devices'
 * saves have diverged, the one with more progress becomes current and the
 * other is kept as a restorable version, so whichever wins, nothing is lost.
 *
 * The score reads only what the player has achieved, never a clock, so a
 * device whose clock is wrong cannot win by it (#167 AC4). Its parts are
 * compared in order, the first that differs deciding, so no weighting has to
 * trade a destination against words: the course's finale, the furthest
 * destination reached, every stamp ever earned (spending stamps loses
 * nothing), the words held by rank, then the culture cards. Each only ever
 * grows in play.
 */
import type { GameState, Rank } from '@yawelo-idle/core';

/** A state's progress, compared part by part in this order. */
export interface ProgressScore {
  /** 1 once the course's last destination is completed, else 0. */
  readonly finale: number;
  /** The furthest destination sailed to. */
  readonly reached: number;
  /** Every Passport Stamp ever earned. */
  readonly stampsEarned: number;
  /** Each word held counts its rank: heard 1, up to mastered 5. */
  readonly wordRanks: number;
  /** Culture cards held. */
  readonly cards: number;
}

const RANK_POINTS: Readonly<Record<Rank, number>> = {
  heard: 1,
  recognised: 2,
  recalled: 3,
  fluent: 4,
  mastered: 5,
};

/** `state`'s progress score. */
export function progressScore(state: GameState): ProgressScore {
  return {
    finale: state.layers.sail.own.finale ? 1 : 0,
    reached: state.layers.sail.own.reached,
    stampsEarned: state.layers.sail.earned,
    wordRanks: Object.values(state.words).reduce(
      (sum, { rank }) => sum + RANK_POINTS[rank],
      0,
    ),
    cards: state.cards.length,
  };
}

/** The parts in the order they are compared. */
const PARTS: readonly (keyof ProgressScore)[] = [
  'finale',
  'reached',
  'stampsEarned',
  'wordRanks',
  'cards',
];

/**
 * 1 when `a` has more progress than `b`, -1 when less, 0 when neither: the
 * first part of the score that differs decides; a tie on every part goes to
 * the state that has accepted more events (`seq`), and a tie on that too is
 * 0, when the save already current stays current.
 */
export function compareProgress(a: GameState, b: GameState): number {
  const left = progressScore(a);
  const right = progressScore(b);
  const part = PARTS.find((name) => left[name] !== right[name]);
  return part === undefined
    ? Math.sign(a.seq - b.seq)
    : Math.sign(left[part] - right[part]);
}
