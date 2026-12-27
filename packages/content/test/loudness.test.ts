import { describe, expect, it } from 'vitest';
import { integratedLoudness } from '../src/loudness';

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

/** `seconds` of a sine at `hz`, peak amplitude `peak` (1 is 0 dBFS). */
const sine = (hz: number, seconds: number, peak = 1, rate = RATE) =>
  Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => peak * Math.sin((2 * Math.PI * hz * i) / rate),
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
