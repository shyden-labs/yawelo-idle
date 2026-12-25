import { describe, expect, it, vi } from 'vitest';
import { fastCoreCount, readSysctl } from '../../scripts/unit-workers.ts';

/**
 * #1312: on a Mac with performance and efficiency cores, the unit suite runs
 * one worker per performance core. Five workers on a laptop with two
 * performance cores made each test 1.4 to 2.1 times slower in total (median
 * 2 to 3.5 times), and under shared load that pushed tests of 95 to 207 ms
 * past the 1 s limit.
 */
const answers =
  (values: Record<string, string>) =>
  (name: string): string | undefined =>
    values[name];

describe('fastCoreCount (#1312)', () => {
  it('gives the performance core count on a machine with two core kinds', () => {
    expect(
      fastCoreCount(answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '2' })),
    ).toBe(2);
  });

  it('reads the count the machine reports, not a fixed figure', () => {
    expect(
      fastCoreCount(answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '10' })),
    ).toBe(10);
  });

  it('leaves a machine with one core kind on the default', () => {
    expect(
      fastCoreCount(answers({ 'hw.nperflevels': '1', 'hw.perflevel0.logicalcpu': '8' })),
    ).toBeUndefined();
  });

  it('leaves a machine that reports no core kinds on the default', () => {
    expect(fastCoreCount(answers({}))).toBeUndefined();
  });

  it('leaves the default when the performance count is missing', () => {
    expect(fastCoreCount(answers({ 'hw.nperflevels': '2' }))).toBeUndefined();
  });

  it.each(['0', '-1', 'two', '1.5', ''])('leaves the default for a count of %j', (count) => {
    expect(
      fastCoreCount(answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': count })),
    ).toBeUndefined();
  });
});

describe('readSysctl (#1312)', () => {
  it('asks sysctl for the value on macOS and trims it', () => {
    const run = vi.fn(() => '2\n');
    expect(readSysctl('hw.nperflevels', 'darwin', run)).toBe('2');
    expect(run).toHaveBeenCalledWith('sysctl', ['-n', 'hw.nperflevels']);
  });

  it('starts nothing on another system', () => {
    const run = vi.fn(() => '2\n');
    expect(readSysctl('hw.nperflevels', 'linux', run)).toBeUndefined();
    expect(run).not.toHaveBeenCalled();
  });

  it('gives nothing when sysctl fails', () => {
    const run = vi.fn((): string => {
      throw new Error('unknown oid');
    });
    expect(readSysctl('hw.nperflevels', 'darwin', run)).toBeUndefined();
  });
});
