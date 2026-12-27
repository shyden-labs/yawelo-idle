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
export const WEIGHTS: readonly { code: string; weight: number }[] = [
  { code: 'KK01', weight: 20.22 },
  { code: 'KK02', weight: 19.66 },
  { code: 'KK03', weight: 14.04 },
  { code: 'KK04', weight: 13.48 },
  { code: 'KK05', weight: 10.11 },
  { code: 'KK06', weight: 8.99 },
  { code: 'KK07', weight: 5.62 },
  { code: 'KK08', weight: 5.06 },
  { code: 'KK09', weight: 2.81 },
  { code: 'KN01', weight: 26.12 },
  { code: 'KN02', weight: 18.66 },
  { code: 'KN03', weight: 17.91 },
  { code: 'KN04', weight: 14.93 },
  { code: 'KN05', weight: 11.19 },
  { code: 'KN06', weight: 7.46 },
  { code: 'KN07', weight: 3.73 },
  { code: 'EK01', weight: 21.43 },
  { code: 'EK02', weight: 19.05 },
  { code: 'EK03', weight: 16.67 },
  { code: 'EK04', weight: 14.29 },
  { code: 'EK05', weight: 11.9 },
  { code: 'EK06', weight: 9.52 },
  { code: 'EK07', weight: 7.14 },
  { code: 'DP01', weight: 29.66 },
  { code: 'DP02', weight: 25.42 },
  { code: 'DP03', weight: 12.71 },
  { code: 'DP04', weight: 12.71 },
  { code: 'DP05', weight: 8.47 },
  { code: 'DP06', weight: 6.78 },
  { code: 'DP07', weight: 4.24 },
  { code: 'AD01', weight: 16.56 },
  { code: 'AD02', weight: 14.9 },
  { code: 'AD03', weight: 14.57 },
  { code: 'AD04', weight: 13.25 },
  { code: 'AD05', weight: 11.59 },
  { code: 'AD06', weight: 9.93 },
  { code: 'AD07', weight: 6.62 },
  { code: 'AD08', weight: 5.3 },
  { code: 'AD09', weight: 3.97 },
  { code: 'AD10', weight: 1.99 },
  { code: 'AD11', weight: 1.32 },
  { code: 'GP01', weight: 21.33 },
  { code: 'GP02', weight: 18.96 },
  { code: 'GP03', weight: 16.59 },
  { code: 'GP04', weight: 14.22 },
  { code: 'GP05', weight: 9.48 },
  { code: 'GP06', weight: 7.58 },
  { code: 'GP07', weight: 5.69 },
  { code: 'GP08', weight: 3.79 },
  { code: 'GP09', weight: 2.37 },
  { code: 'GF01', weight: 23.53 },
  { code: 'GF02', weight: 20.59 },
  { code: 'GF03', weight: 17.65 },
  { code: 'GF04', weight: 14.71 },
  { code: 'GF05', weight: 11.76 },
  { code: 'GF06', weight: 5.29 },
  { code: 'GF07', weight: 3.53 },
  { code: 'GF08', weight: 2.94 },
];
