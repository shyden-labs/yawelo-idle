import { readFileSync } from 'node:fs';
import type { GameState } from '@yawelo-idle/core';
import { describe, expect, it } from 'vitest';
import { canonicalBytes, loadBlob, save, toBlob } from '../src/index.ts';

/**
 * The cost of a 5-week save (#159 AC4): the golden log's Diligent-style
 * player (core's fixtures/golden-log.ts) at the start of day 34, the last
 * whole state its starts fixture holds (slice 408 since #1491; 396 before),
 * found by reading the file, so a regenerated log cannot move it out from
 * under the test. Its state is plain JSON, so it is read from the line
 * itself, without core's fixture code.
 *
 * CPU is this thread's (user + system, `process.threadCpuUsage()`), never
 * wall time and never the whole process's (#1333): the process's also
 * counts V8's background compiler and garbage-collector threads, which
 * varied from a third to half of it (laptop and CI, 2026-12-26) and once
 * read 789 ms in CI's coverage job. Measured on the laptop, 2026-12-26: the
 * first, cold round (the one this test takes) 21 ms on this thread, warm
 * rounds 7 to 13 ms; on CI 41 ms in the unit job and 61 to 114 ms in the
 * coverage jobs (scratch PR #1334). The bound is #159 AC4's budget itself,
 * 400 ms, so it fails a save that breaks the budget, about 3.5x CI's
 * slowest round seen. The blob is 12,176 bytes of 74,030 canonical, the
 * same on every run, so its bound is close: about 1.25x.
 */
const STARTS = new URL(
  '../../core/fixtures/golden-starts.jsonl',
  import.meta.url,
);
const CPU_BOUND_MS = 400;
const SIZE_BOUND_BYTES = 15_000;

function fiveWeekState(): GameState {
  const whole = readFileSync(STARTS, 'utf8')
    .split('\n')
    .filter((line) => line.includes('"start":'));
  const read = JSON.parse(whole.at(-1) ?? '{}') as {
    start?: { state: GameState };
  };
  if (read.start === undefined) throw new Error('no whole state in the starts');
  return read.start.state;
}

describe('a 5-week Diligent-style save (#159 AC4)', () => {
  it(`is written and read back in under ${String(CPU_BOUND_MS)} ms of its thread’s CPU, as a blob under ${String(SIZE_BOUND_BYTES)} bytes`, () => {
    const saved = save(fiveWeekState(), {}, 'synthetic-1');
    const before = process.threadCpuUsage();
    const blob = toBlob(saved);
    const result = loadBlob(blob);
    const used = process.threadCpuUsage(before);
    const cpuMs = (used.user + used.system) / 1_000;
    expect.soft(result.ok, 'read back').toBe(true);
    expect.soft(cpuMs, 'thread CPU, ms').toBeLessThan(CPU_BOUND_MS);
    expect.soft(blob.byteLength, 'blob bytes').toBeLessThan(SIZE_BOUND_BYTES);
    expect
      .soft(canonicalBytes(saved).byteLength, 'the save is the 5-week one')
      .toBeGreaterThan(70_000);
  });
});
