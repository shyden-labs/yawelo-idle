import { describe, expect, it } from 'vitest';
import { RETENTION_DAYS, retiredBefore } from './report-store';

/**
 * How long a report is kept (#855 AC2): a year, as shyden.co.uk keeps them
 * (shyden-labs/shyden.co.uk#1140), counted in whole UTC days.
 */
describe('retiredBefore', () => {
  it('keeps reports for 365 days', () => {
    expect(RETENTION_DAYS).toBe(365);
  });

  it.each([
    ['2026-12-29', '2025-12-29'],
    ['2026-01-01', '2025-01-01'],
    // 2024 is a leap year, so 365 days back is a day after the same date.
    ['2025-01-01', '2024-01-02'],
    ['2028-02-29', '2027-03-01'],
    ['2028-03-01', '2027-03-02'],
  ])('a report stored on %s is kept from %s', (day, from) => {
    expect(retiredBefore(day)).toBe(from);
  });
});
