import { describe, expect, it } from 'vitest';
import { integratedLoudness, truePeak } from '../src/loudness';

/**
 * Integrated loudness by ITU-R BS.1770-4 (#288 AC4): K-weighting, 400 ms
 * blocks every 100 ms, the absolute gate at -70 LKFS and the relative gate
 * 10 LU below the absolutely gated loudness.
 *
 * The standard's own reference (BS.1770-4, Annex 1): "when a 0 dB FS 1 kHz
 * sine wave is applied to the left, centre, or right channel input, the
 * indicated loudness will equal -3.01 LKFS". 997 Hz is used, as test signals
 * conventionally are, so the tone does not sit on a whole number of samples.
 */

const RATE = 48_000;

/**
 * `out` filled with `at(i)` in a plain loop. `Float32Array.from` with a map
 * builds the same samples about 4x slower, and building was ~3/4 of each
 * case's time (#1542).
 */
function filled<T extends Float32Array | Float64Array>(
  out: T,
  at: (i: number) => number,
): T {
  for (let i = 0; i < out.length; i++) out[i] = at(i);
  return out;
}

/** `seconds` of a sine at `hz`, peak amplitude `peak` (1 is 0 dBFS). */
const sine = (hz: number, seconds: number, peak = 1, rate = RATE) =>
  filled(
    new Float32Array(Math.round(seconds * rate)),
    (i) => peak * Math.sin((2 * Math.PI * hz * i) / rate),
  );

const silence = (seconds: number, rate = RATE) =>
  new Float32Array(Math.round(seconds * rate));

const join = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

describe('integratedLoudness (ITU-R BS.1770-4)', () => {
  it('reads -3.01 LKFS for a 0 dBFS 997 Hz sine on one channel', () => {
    expect(integratedLoudness([sine(997, 5)], RATE)).toBeCloseTo(-3.01, 1);
  });

  it('reads 0 LKFS for the same sine on both channels of a stereo pair', () => {
    const tone = sine(997, 5);
    expect(integratedLoudness([tone, tone], RATE)).toBeCloseTo(0, 1);
  });

  it('falls by 20 LU for a sine 20 dB quieter', () => {
    expect(integratedLoudness([sine(997, 5, 0.1)], RATE)).toBeCloseTo(
      -23.01,
      1,
    );
  });

  it.each([44_100, 32_000])(
    'reads the same at %i Hz, the filters computed for the rate',
    (rate) => {
      expect(integratedLoudness([sine(997, 5, 1, rate)], rate)).toBeCloseTo(
        -3.01,
        1,
      );
    },
  );

  it('weights a 50 Hz tone down by the K-weighting high-pass', () => {
    // BS.1770's high-pass cuts low frequencies: a 50 Hz tone reads well
    // below the same tone at 997 Hz.
    expect(integratedLoudness([sine(50, 5)], RATE)).toBeLessThan(-4);
  });

  // The blocks straddling a tone's end are partly loud and rightly pass the
  // gates, so each gated reading is compared with the same tone followed by
  // just 0.3 s of silence: the same edge blocks, nothing more to gate.
  const edged = integratedLoudness([join(sine(997, 3), silence(0.3))], RATE);

  it('leaves silence out by the absolute gate', () => {
    expect(
      integratedLoudness([join(sine(997, 3), silence(10))], RATE),
    ).toBeCloseTo(edged, 6);
  });

  it('reads -Infinity for a tone below the absolute gate', () => {
    // About -75 LKFS: quiet, but not silence, so only the -70 LKFS gate
    // drops it (the relative gate alone would keep it).
    expect(integratedLoudness([sine(997, 5, 10 ** (-72 / 20))], RATE)).toBe(
      -Infinity,
    );
  });

  it('leaves quiet passages out by the relative gate', () => {
    // A tone 30 dB down is above the absolute gate but more than 10 LU
    // below the loud part, so it does not pull the reading down.
    expect(
      integratedLoudness(
        [join(sine(997, 3), sine(997, 3, 10 ** (-30 / 20)))],
        RATE,
      ),
    ).toBeCloseTo(edged, 2);
  });

  it('counts a passage within 10 LU of the loud part', () => {
    // Half the time at 0 dBFS, half at -6 dBFS (a quarter of the power):
    // both pass the gates, so the reading is their mean power, -3.01 LKFS
    // plus 10 log10((1 + 0.25) / 2), about -5.05.
    const loud = sine(997, 3);
    const half = sine(997, 3, 0.5);
    const expected = -3.01 + 10 * Math.log10((1 + 0.25) / 2);
    expect(integratedLoudness([join(loud, half)], RATE)).toBeCloseTo(
      expected,
      1,
    );
  });

  it.each([
    ['nothing at all', [new Float32Array(0)]],
    ['less than one 400 ms block', [sine(997, 0.3)]],
    ['silence only', [silence(5)]],
  ])('is -Infinity for %s', (_case, channels) => {
    expect(integratedLoudness(channels, RATE)).toBe(-Infinity);
  });

  it.each([
    ['no channel', [] as Float32Array[], RATE],
    ['channels of different lengths', [silence(1), silence(2)], RATE],
    ['a rate of zero', [silence(1)], 0],
  ])('refuses %s', (_case, channels, rate) => {
    expect(() => integratedLoudness(channels, rate)).toThrow();
  });
});

/**
 * True peak (#288; ITU-R BS.1770-4 Annex 2) against EBU Tech 3341 (2023)
 * §2.6, Table 2, test signals 15 to 23: each "Max. true-peak level = X
 * +0.2/-0.4 dBTP". Each tone is stereo, tapered with a 10 ms fade in and out.
 */
const fadeMs = 10;

/** A stereo tone of `samples` samples at `rate`, made by `at(i)`, with the 10 ms tapers. */
function tapered(samples: number, rate: number, at: (i: number) => number) {
  const fade = Math.round((fadeMs / 1000) * rate);
  const one = filled(new Float32Array(samples), (i) => {
    const gain = Math.min(1, i / fade, (samples - 1 - i) / fade);
    return gain * at(i);
  });
  return [one, one.slice()];
}

/** EBU signals 15 to 19: a sine at rate / `divisor`, `amplitude` FFS, starting at `phase` degrees. */
const ebuSine = (
  divisor: number,
  amplitude: number,
  phase: number,
  rate = RATE,
) =>
  tapered(
    rate,
    rate,
    (i) =>
      amplitude *
      Math.sin((2 * Math.PI * i) / divisor + (phase * Math.PI) / 180),
  );

/** Within EBU Tech 3341's tolerance of `expected`: 0.2 dB over, 0.4 dB under. */
const withinEbu = (measured: number, expected: number) =>
  measured >= expected - 0.4 && measured <= expected + 0.2;

/**
 * EBU signals 20 to 23: a sine at fs/6, 0.50 FFS, holding one period of a
 * sine at fs/4, 1.00 FFS, continuous in phase at both sides; made at 4 fs,
 * low-passed and kept every 4th sample from `offset`. The low-pass is a
 * Blackman-windowed sinc, 511 taps, cut at fs/2 (the test's own, not the
 * code's interpolator).
 */
function ebuBurst(offset: number, rate = RATE) {
  // 0.1 s at 4 fs: the burst, centred, with the 10 ms tapers well clear of it.
  // A 1 s signal measured the same and cost each case ~90 ms to build (#1542).
  const length = (4 * rate) / 10;
  const slow = (2 * Math.PI) / (6 * 4);
  const fast = (2 * Math.PI) / (4 * 4);
  // The burst starts where the slow sine crosses zero going up, so the phase
  // is continuous: one period of the fast sine is 16 samples at 4 fs.
  const start = 24 * Math.floor(length / 48);
  const made = filled(new Float64Array(length), (i) => {
    if (i >= start && i < start + 16) return Math.sin(fast * (i - start));
    const shifted = i >= start + 16 ? i - 16 : i;
    return 0.5 * Math.sin(slow * shifted);
  });
  const taps = 511;
  const half = (taps - 1) / 2;
  const cut = 0.5 / 4;
  const kernel = filled(new Float64Array(taps), (k) => {
    const n = k - half;
    const sinc =
      n === 0 ? 2 * cut : Math.sin(2 * Math.PI * cut * n) / (Math.PI * n);
    const w =
      0.42 -
      0.5 * Math.cos((2 * Math.PI * k) / (taps - 1)) +
      0.08 * Math.cos((4 * Math.PI * k) / (taps - 1));
    return sinc * w;
  });
  const sum = kernel.reduce((a, b) => a + b, 0);
  const kept = Math.floor((length - offset) / 4);
  return tapered(kept, rate, (j) => {
    const centre = offset + 4 * j;
    let acc = 0;
    for (let k = 0; k < taps; k += 1) {
      const at = centre + k - half;
      if (at >= 0 && at < length) acc += (made[at] ?? 0) * (kernel[k] ?? 0);
    }
    return acc / sum;
  });
}

describe('truePeak (ITU-R BS.1770-4 Annex 2, EBU Tech 3341 signals 15 to 23)', () => {
  it.each([
    [15, 4, 0.5, 0, -6],
    [16, 4, 0.5, 45, -6],
    [17, 6, 0.5, 60, -6],
    [18, 8, 0.5, 67.5, -6],
    [19, 4, 1.41, 45, 3],
  ])(
    'EBU signal %s (a sine at fs/%s, %s FFS, phase %s degrees) reads %s dBTP within +0.2/-0.4',
    (_signal, divisor, amplitude, phase, expected) => {
      const measured = truePeak(ebuSine(divisor, amplitude, phase), RATE);
      expect({ measured, within: withinEbu(measured, expected) }).toEqual({
        measured,
        within: true,
      });
    },
  );

  it.each([
    [20, 0],
    [21, 1],
    [22, 2],
    [23, 3],
  ])(
    'EBU signal %s (the fs/4 burst, kept from offset %s) reads 0.0 dBTP within +0.2/-0.4',
    (_signal, offset) => {
      const measured = truePeak(ebuBurst(offset), RATE);
      expect({ measured, within: withinEbu(measured, 0) }).toEqual({
        measured,
        within: true,
      });
    },
  );

  it('reads EBU signal 16 alike at 44.1 kHz', () => {
    const measured = truePeak(ebuSine(4, 0.5, 45, 44_100), 44_100);
    expect({ measured, within: withinEbu(measured, -6) }).toEqual({
      measured,
      within: true,
    });
  });

  it('sees a click in the very last sample (the filter runs past the end)', () => {
    const click = silence(1);
    click[click.length - 1] = 0.5;
    expect(truePeak([click], RATE)).toBeGreaterThanOrEqual(-6.02 - 0.4);
  });

  it('reads a peak that is negative only by its size', () => {
    const dip = filled(
      new Float32Array(RATE),
      (i) => -0.5 * Math.max(0, Math.sin((2 * Math.PI * 997 * i) / RATE)),
    );
    const measured = truePeak([dip], RATE);
    expect({ measured, within: withinEbu(measured, -6.02) }).toEqual({
      measured,
      within: true,
    });
  });

  it('reads -Infinity for silence', () => {
    expect(truePeak([silence(1), silence(1)], RATE)).toBe(-Infinity);
  });

  it.each([
    ['no channel', [], RATE],
    ['channels of different lengths', [silence(1), silence(2)], RATE],
    ['a rate of zero', [silence(1)], 0],
  ])('refuses %s', (_case, channels, rate) => {
    expect(() => truePeak(channels, rate)).toThrow(/^truePeak: /);
  });
});
