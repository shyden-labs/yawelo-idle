import { describe, expect, it } from 'vitest';
import {
  type Answer,
  aspectScore,
  isHigh,
  profile,
  WEIGHTS,
} from '../../scripts/child-risk-score';

/**
 * scripts/child-risk-score.ts (#1327): the worksheet's formula, KepMen
 * 142/2026 Lampiran II chapter IV: "Skor Risiko Parameter Penilaian = Bobot
 * Risiko (%) x Status Parameter Penilaian", an aspect's score their sum, and
 * "Suatu aspek dikategorisasikan berisiko tinggi apabila skor risiko aspek
 * yang diperoleh melebihi 50%"; the profile is high when one of the seven
 * aspects is.
 */
const answer = (code: string, weight: number, found: boolean): Answer => ({
  code,
  weight,
  found,
});

describe('an aspect’s score (#1327)', () => {
  it('adds the weight of each parameter found, and nothing for one not found', () => {
    expect(
      aspectScore([
        answer('AD01', 16.56, true),
        answer('AD02', 14.9, false),
        answer('AD06', 9.93, true),
      ]),
    ).toBe(26.49);
  });

  it('is 0 when nothing is found', () => {
    expect(aspectScore([answer('AD01', 16.56, false)])).toBe(0);
  });

  it('is 100 when every parameter of an aspect weighing 100 is found', () => {
    expect(
      aspectScore([answer('EK01', 60, true), answer('EK02', 40, true)]),
    ).toBe(100);
  });

  it('keeps two decimals, as the decree’s weights do', () => {
    expect(aspectScore([answer('A', 0.1, true), answer('B', 0.2, true)])).toBe(
      0.3,
    );
  });
});

describe('a high aspect (#1327)', () => {
  it.each([
    [50, false],
    [50.01, true],
    [49.99, false],
    [0, false],
    [100, true],
  ])('a score of %s is high: %s', (score, high) => {
    expect(isHigh(score)).toBe(high);
  });
});

describe('the profile (#1327)', () => {
  it('is low when no aspect is over 50%', () => {
    expect(
      profile({
        AD: [answer('AD01', 50, true), answer('AD02', 50, false)],
        KN: [answer('KN01', 100, false)],
      }),
    ).toBe('low');
  });

  it('is high when one aspect is over 50%, whatever the others', () => {
    expect(
      profile({
        AD: [answer('AD01', 50.01, true)],
        KN: [answer('KN01', 100, false)],
      }),
    ).toBe('high');
  });
});

describe('the worksheet’s weights, KepMen 219/2026 Lampiran II (#1327)', () => {
  const ASPECTS = ['KK', 'KN', 'EK', 'DP', 'AD', 'GP', 'GF'] as const;
  const COUNTS = { KK: 9, KN: 7, EK: 7, DP: 7, AD: 11, GP: 9, GF: 8 } as const;

  it.each(ASPECTS)(
    'aspect %s has its parameters, numbered from 01',
    (aspect) => {
      expect(
        WEIGHTS.filter(({ code }) => code.startsWith(aspect)).map(
          ({ code }) => code,
        ),
      ).toEqual(
        Array.from(
          { length: COUNTS[aspect] },
          (_, at) => `${aspect}${String(at + 1).padStart(2, '0')}`,
        ),
      );
    },
  );

  it.each(ASPECTS)(
    'aspect %s weighs 100 percent, within the decree’s two-decimal rounding',
    (aspect) => {
      const total = WEIGHTS.filter(({ code }) =>
        code.startsWith(aspect),
      ).reduce((sum, { weight }) => sum + weight, 0);
      expect(Math.abs(total - 100)).toBeLessThanOrEqual(0.02);
    },
  );
});
