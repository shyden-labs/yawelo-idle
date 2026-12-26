/**
 * How much a save has progressed (#167 AC1; spec §6.6): when two devices'
 * saves have diverged, the one with more progress becomes current and the
 * other is kept as a restorable version.
 */
import type { GameState } from '@yawelo-idle/core';

/** A state's progress, compared part by part in this order. */
export interface ProgressScore {
  readonly finale: number;
  readonly reached: number;
  readonly stampsEarned: number;
  readonly wordRanks: number;
  readonly cards: number;
}

export function progressScore(_state: GameState): ProgressScore {
  throw new Error('progressScore: not written yet (#167 AC1)');
}

export function compareProgress(_a: GameState, _b: GameState): number {
  throw new Error('compareProgress: not written yet (#167 AC1)');
}
