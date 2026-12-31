import { execFileSync } from 'node:child_process';

/**
 * How many workers the unit suite runs (#1312).
 *
 * On a Mac with performance and efficiency cores, workers past the
 * performance cores run on the slower cores. On Shyden's laptop (2
 * performance, 4 efficiency) five workers made each test 1.4 to 2.1 times
 * slower in total (median 2 to 3.5 times) than two, and under other sessions'
 * load that pushed tests of 95 to 207 ms past the 1 s limit. Every other
 * machine, CI's runners included, keeps Vitest's default.
 */

/** Reads one sysctl value, or undefined when there is none. */
export type ReadValue = (name: string) => string | undefined;

/** Runs a program and gives its standard output. */
export type RunProgram = (file: string, args: readonly string[]) => string;

/** The performance core count on a machine with two or more core kinds, else undefined. */
export function fastCoreCount(read: ReadValue): number | undefined {
  if (Number(read('hw.nperflevels')) < 2) return undefined;
  const count = read('hw.perflevel0.logicalcpu');
  return count !== undefined && /^[1-9]\d*$/.test(count)
    ? Number(count)
    : undefined;
}

/** A sysctl value on macOS; undefined on any other system or when sysctl fails. */
export function readSysctl(
  name: string,
  platform: string,
  run: RunProgram,
): string | undefined {
  if (platform !== 'darwin') return undefined;
  try {
    return run('sysctl', ['-n', name]).trim();
  } catch {
    return undefined;
  }
}

/** Runs a program with Node's own call and gives its output as text. */
const runSync: RunProgram = (file, args) =>
  execFileSync(file, [...args], { encoding: 'utf8' });

/** The unit suite's worker count for this machine, or undefined for Vitest's default. */
export function unitWorkers(
  platform: string = process.platform,
  run: RunProgram = runSync,
): number | undefined {
  return fastCoreCount((name) => readSysctl(name, platform, run));
}

/**
 * Vitest's options for a worker count: `maxWorkers` when counted, none at
 * all otherwise, since exactOptionalPropertyTypes refuses an undefined value
 * there (#1471).
 */
export function workerOptions(workers: number | undefined): {
  maxWorkers?: number;
} {
  return workers === undefined ? {} : { maxWorkers: workers };
}
