/**
 * Scores the game's risk to children on Komdigi's self-assessment worksheet
 * (#1327): KepMen 142/2026 Lampiran II, as reissued by KepMen 219/2026.
 * Each parameter is answered found (YA/DITEMUKAN) or not (TIDAK/TIDAK
 * DITEMUKAN), and the worksheet prints a weight under each column: most rows
 * weigh on YA, but twelve safeguards (block and report, a DPO, save progress
 * and others) print YA 0 and weigh on TIDAK, their risk being the safeguard's
 * absence. A parameter scores the weight of the column its answer picks; an
 * aspect's score is their sum; an aspect over 50% is high, and one high
 * aspect makes the whole profile high (Lampiran II, chapter IV).
 */

/** One answered parameter of the worksheet. */
export interface Answer extends Weight {
  readonly found: boolean;
}

/** A parameter's two printed weights, in percent: one of them is 0. */
export interface Weight {
  readonly code: string;
  readonly ya: number;
  readonly tidak: number;
}

/** An aspect's risk score in percent: each answer's column, summed. */
export function aspectScore(answers: readonly Answer[]): number {
  const sum = answers.reduce(
    (total, { ya, tidak, found }) => total + (found ? ya : tidak),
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
export const WEIGHTS: readonly Weight[] = [
  { code: 'KK01', ya: 20.22, tidak: 0 },
  { code: 'KK02', ya: 19.66, tidak: 0 },
  { code: 'KK03', ya: 14.04, tidak: 0 },
  { code: 'KK04', ya: 13.48, tidak: 0 },
  { code: 'KK05', ya: 10.11, tidak: 0 },
  { code: 'KK06', ya: 8.99, tidak: 0 },
  { code: 'KK07', ya: 5.62, tidak: 0 },
  { code: 'KK08', ya: 5.06, tidak: 0 },
  { code: 'KK09', ya: 2.81, tidak: 0 },
  { code: 'KN01', ya: 26.12, tidak: 0 },
  { code: 'KN02', ya: 18.66, tidak: 0 },
  { code: 'KN03', ya: 17.91, tidak: 0 },
  { code: 'KN04', ya: 14.93, tidak: 0 },
  { code: 'KN05', ya: 11.19, tidak: 0 },
  { code: 'KN06', ya: 0, tidak: 7.46 },
  { code: 'KN07', ya: 3.73, tidak: 0 },
  { code: 'EK01', ya: 21.43, tidak: 0 },
  { code: 'EK02', ya: 19.05, tidak: 0 },
  { code: 'EK03', ya: 16.67, tidak: 0 },
  { code: 'EK04', ya: 14.29, tidak: 0 },
  { code: 'EK05', ya: 11.9, tidak: 0 },
  { code: 'EK06', ya: 9.52, tidak: 0 },
  { code: 'EK07', ya: 7.14, tidak: 0 },
  { code: 'DP01', ya: 29.66, tidak: 0 },
  { code: 'DP02', ya: 25.42, tidak: 0 },
  { code: 'DP03', ya: 0, tidak: 12.71 },
  { code: 'DP04', ya: 0, tidak: 12.71 },
  { code: 'DP05', ya: 8.47, tidak: 0 },
  { code: 'DP06', ya: 0, tidak: 6.78 },
  { code: 'DP07', ya: 0, tidak: 4.24 },
  { code: 'AD01', ya: 16.56, tidak: 0 },
  { code: 'AD02', ya: 14.9, tidak: 0 },
  { code: 'AD03', ya: 14.57, tidak: 0 },
  { code: 'AD04', ya: 13.25, tidak: 0 },
  { code: 'AD05', ya: 11.59, tidak: 0 },
  { code: 'AD06', ya: 9.93, tidak: 0 },
  { code: 'AD07', ya: 6.62, tidak: 0 },
  { code: 'AD08', ya: 5.3, tidak: 0 },
  { code: 'AD09', ya: 3.97, tidak: 0 },
  { code: 'AD10', ya: 0, tidak: 1.99 },
  { code: 'AD11', ya: 0, tidak: 1.32 },
  { code: 'GP01', ya: 21.33, tidak: 0 },
  { code: 'GP02', ya: 18.96, tidak: 0 },
  { code: 'GP03', ya: 16.59, tidak: 0 },
  { code: 'GP04', ya: 14.22, tidak: 0 },
  { code: 'GP05', ya: 9.48, tidak: 0 },
  { code: 'GP06', ya: 7.58, tidak: 0 },
  { code: 'GP07', ya: 5.69, tidak: 0 },
  { code: 'GP08', ya: 3.79, tidak: 0 },
  { code: 'GP09', ya: 0, tidak: 2.37 },
  { code: 'GF01', ya: 23.53, tidak: 0 },
  { code: 'GF02', ya: 0, tidak: 20.59 },
  { code: 'GF03', ya: 0, tidak: 17.65 },
  { code: 'GF04', ya: 0, tidak: 14.71 },
  { code: 'GF05', ya: 11.76, tidak: 0 },
  { code: 'GF06', ya: 5.29, tidak: 0 },
  { code: 'GF07', ya: 3.53, tidak: 0 },
  { code: 'GF08', ya: 0, tidak: 2.94 },
];
