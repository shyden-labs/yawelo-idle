import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
  fastCoreCount,
  readSysctl,
  unitWorkers,
  workerOptions,
} from '../../scripts/unit-workers.ts';

// The unit setup refuses every process start; unitWorkers' real call is
// stood in for here and checked by its arguments.
vi.mock('node:child_process', () => ({
  execFileSync: vi.fn(() => '2\n'),
}));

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
      fastCoreCount(
        answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '2' }),
      ),
    ).toBe(2);
  });

  it('reads the count the machine reports, not a fixed figure', () => {
    expect(
      fastCoreCount(
        answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '10' }),
      ),
    ).toBe(10);
  });

  it('leaves a machine with one core kind on the default', () => {
    expect(
      fastCoreCount(
        answers({ 'hw.nperflevels': '1', 'hw.perflevel0.logicalcpu': '8' }),
      ),
    ).toBeUndefined();
  });

  it('leaves a machine that reports no core kinds on the default', () => {
    expect(fastCoreCount(answers({}))).toBeUndefined();
  });

  it('leaves the default when the performance count is missing', () => {
    expect(fastCoreCount(answers({ 'hw.nperflevels': '2' }))).toBeUndefined();
  });

  it.each(['0', '-1', 'two', '1.5', ''])(
    'leaves the default for a count of %j',
    (count) => {
      expect(
        fastCoreCount(
          answers({ 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': count }),
        ),
      ).toBeUndefined();
    },
  );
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

describe('unitWorkers (#1312)', () => {
  it('runs one worker per performance core on a Mac with two core kinds', () => {
    const run = vi.fn((_file: string, args: readonly string[]) =>
      args[1] === 'hw.nperflevels' ? '2\n' : '3\n',
    );
    expect(unitWorkers('darwin', run)).toBe(3);
  });

  it('keeps the default on another system, starting nothing', () => {
    const run = vi.fn(() => '2\n');
    expect(unitWorkers('linux', run)).toBeUndefined();
    expect(run).not.toHaveBeenCalled();
  });

  it('asks sysctl itself, as text, when given no program to run', () => {
    expect(unitWorkers('darwin')).toBe(2);
    expect(execFileSync).toHaveBeenCalledWith(
      'sysctl',
      ['-n', 'hw.nperflevels'],
      {
        encoding: 'utf8',
      },
    );
  });
});

describe('workerOptions (#1471)', () => {
  it('sets maxWorkers to a counted number', () => {
    expect(workerOptions(2)).toEqual({ maxWorkers: 2 });
  });

  it('leaves maxWorkers out when there is no count, so Vitest keeps its default', () => {
    expect(workerOptions(undefined)).toEqual({});
    expect('maxWorkers' in workerOptions(undefined)).toBe(false);
  });
});
