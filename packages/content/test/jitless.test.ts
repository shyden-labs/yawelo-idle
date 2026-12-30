import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import '../src/index';

/**
 * The game page's Content-Security-Policy allows no eval, and Zod 4 probes
 * `new Function` unless told to run without it. The probe's throw is caught,
 * but Firefox still reports it as a blocked eval, so the page shows a
 * console error the moment a course pack is read (#130, run 52575166712).
 * Zod's `jitless` setting skips the probe (zod/v4/core/util.js, allowsEval).
 */
describe('reading a course pack under a strict Content-Security-Policy', () => {
  it('sets Zod to run without eval as soon as the content package loads', () => {
    expect(z.config().jitless).toBe(true);
  });
});
