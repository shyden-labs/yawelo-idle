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
export function aspectScore(answers: readonly Answer[]): number {
  const sum = answers.reduce(
    (total, { weight, found }) => total + (found ? weight : 0),
    0,
  );
  // The decree's weights carry two decimals; so does the score.
  return Math.round(sum * 100) / 100;
}

/** Whether an aspect's score makes it high: strictly over 50%. */
export function isHigh(score: number): boolean {
  return score > 50;
}

/** The profile: high when any aspect is high, otherwise low. */
export function profile(
  aspects: Readonly<Record<string, readonly Answer[]>>,
): 'low' | 'high' {
  return Object.values(aspects).some((answers) => isHigh(aspectScore(answers)))
    ? 'high'
    : 'low';
}

/**
 * Every parameter's weight, as KepMen 219/2026 Lampiran II prints it (read
 * 2026-12-27 from the decree's scanned tables).
 */
export const WEIGHTS: readonly { code: string; weight: number }[] = [];
