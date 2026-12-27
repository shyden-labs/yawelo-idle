/**
 * Scores the game's risk to children on Komdigi's self-assessment worksheet
 * (#1327): KepMen 142/2026 Lampiran II, as reissued by KepMen 219/2026.
 * Each parameter is answered found (YA/DITEMUKAN, status 1) or not
 * (TIDAK/TIDAK DITEMUKAN, status 0); an aspect's score is the sum of each
 * parameter's weight times its status; an aspect over 50% is high, and one
 * high aspect makes the whole profile high (Lampiran II, chapter IV).
 */

/** One answered parameter of the worksheet. */
export interface Answer {
  readonly code: string;
  readonly weight: number;
  readonly found: boolean;
}

/** An aspect's risk score in percent: sum of weight x status. */
export function aspectScore(_answers: readonly Answer[]): number {
  throw new Error('not written yet (#1327)');
}

/** Whether an aspect's score makes it high: strictly over 50%. */
export function isHigh(_score: number): boolean {
  throw new Error('not written yet (#1327)');
}

/** The profile: high when any aspect is high, otherwise low. */
export function profile(
  _aspects: Readonly<Record<string, readonly Answer[]>>,
): 'low' | 'high' {
  throw new Error('not written yet (#1327)');
}
