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
  return count !== undefined && /^[1-9]\d*$/.test(count) ? Number(count) : undefined;
}

/** A sysctl value on macOS; undefined on any other system or when sysctl fails. */
export function readSysctl(name: string, platform: string, run: RunProgram): string | undefined {
  if (platform !== 'darwin') return undefined;
  try {
    return run('sysctl', ['-n', name]).trim();
  } catch {
    return undefined;
  }
}


/** Stub for the red run (#1312). */
export function unitWorkers(_platform?: string, _run?: RunProgram): number | undefined {
  return -1;
}
