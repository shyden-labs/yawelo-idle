/**
 * Integrated loudness by ITU-R BS.1770-4 (#288 AC4), in LKFS (the same scale
 * as LUFS), for mono or stereo audio as decoded samples.
 *
 * 1. K-weighting: a high-shelf stage, then a high-pass stage. Their
 *    coefficients are computed for the sample rate from the analogue
 *    prototype the standard's 48 kHz coefficients come from (the same
 *    derivation libebur128 uses), so 44.1 kHz and 32 kHz read alike.
 * 2. Mean square per channel over 400 ms blocks, a new block every 100 ms.
 * 3. Gating: blocks below -70 LKFS are dropped (the absolute gate), then
 *    blocks more than 10 LU below the loudness of those left (the relative
 *    gate). The loudness of what remains is the reading.
 *
 * Channel weights are 1 for left, right and centre, the only channels a game
 * file carries here. Returns -Infinity when no block passes the gates
 * (silence, or less than one 400 ms block).
 */

const ABSOLUTE_GATE = -70;
const RELATIVE_GATE = -10;
const BLOCK_SECONDS = 0.4;
const STEP_SECONDS = 0.1;

interface Biquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

/** Stage 1, the high shelf modelling the head (BS.1770-4 Table 1 at 48 kHz). */
function shelf(rate: number): Biquad {
  const f0 = 1681.974450955533;
  const gainDb = 3.999843853973347;
  const q = 0.7071752369554196;
  const k = Math.tan((Math.PI * f0) / rate);
  const vh = 10 ** (gainDb / 20);
  const vb = vh ** 0.4996667741545416;
  const a0 = 1 + k / q + k * k;
  return {
    b0: (vh + (vb * k) / q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0,
  };
}

/** Stage 2, the RLB high-pass (BS.1770-4 Table 2 at 48 kHz). */
function highPass(rate: number): Biquad {
  const f0 = 38.13547087602444;
  const q = 0.5003270373238773;
  const k = Math.tan((Math.PI * f0) / rate);
  const a0 = 1 + k / q + k * k;
  return {
    b0: 1,
    b1: -2,
    b2: 1,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0,
  };
}

/** One biquad over the whole signal (direct form I). */
function filter(input: Float64Array, f: Biquad): Float64Array {
  const out = new Float64Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i] ?? 0;
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    out[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

const loudnessOf = (power: number) => -0.691 + 10 * Math.log10(power);

export function integratedLoudness(
  channels: readonly Float32Array[],
  sampleRate: number,
): number {
  if (channels.length === 0) throw new Error('integratedLoudness: no channel');
  if (!(sampleRate > 0))
    throw new Error(`integratedLoudness: sample rate ${String(sampleRate)}`);
  const length = channels[0]?.length ?? 0;
  if (channels.some((c) => c.length !== length))
    throw new Error('integratedLoudness: channels of different lengths');

  const s1 = shelf(sampleRate);
  const s2 = highPass(sampleRate);
  const weighted = channels.map((c) =>
    filter(filter(Float64Array.from(c), s1), s2),
  );

  const block = Math.round(BLOCK_SECONDS * sampleRate);
  const step = Math.round(STEP_SECONDS * sampleRate);
  // Each block's power: the channel mean squares, summed (weights all 1).
  const powers: number[] = [];
  for (let start = 0; start + block <= length; start += step) {
    let power = 0;
    for (const w of weighted) {
      let sum = 0;
      for (let i = start; i < start + block; i++) sum += (w[i] ?? 0) ** 2;
      power += sum / block;
    }
    powers.push(power);
  }

  const mean = (ps: number[]) => ps.reduce((a, b) => a + b, 0) / ps.length;
  const absolute = powers.filter((p) => loudnessOf(p) > ABSOLUTE_GATE);
  if (absolute.length === 0) return -Infinity;
  const threshold = loudnessOf(mean(absolute)) + RELATIVE_GATE;
  const relative = absolute.filter((p) => loudnessOf(p) > threshold);
  return loudnessOf(mean(relative));
}

/** Over-sampling factor: Annex 2's 4 times. */
const OVERSAMPLE = 4;
/** Taps of the interpolation filter per phase, the 12 of Annex 2's example. */
const TAPS_PER_PHASE = 16;

/**
 * The interpolation filter: a low-pass at the original Nyquist frequency, as a
 * windowed sinc (Blackman window) over OVERSAMPLE x TAPS_PER_PHASE taps,
 * scaled so each phase passes a constant through unchanged. Annex 2's table is
 * one such filter; any that meets the tolerances of EBU Tech 3341's true-peak
 * signals (15 to 23, tested) measures alike.
 */
const INTERPOLATOR: readonly (readonly number[])[] = (() => {
  const length = OVERSAMPLE * TAPS_PER_PHASE;
  const centre = (length - 1) / 2;
  const taps = Array.from({ length }, (_, k) => {
    const x = (k - centre) / OVERSAMPLE;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const w =
      0.42 -
      0.5 * Math.cos((2 * Math.PI * (k + 0.5)) / length) +
      0.08 * Math.cos((4 * Math.PI * (k + 0.5)) / length);
    return sinc * w;
  });
  return Array.from({ length: OVERSAMPLE }, (_, phase) => {
    const own = taps.filter((_, k) => k % OVERSAMPLE === phase);
    const sum = own.reduce((a, b) => a + b, 0);
    return own.map((tap) => tap / sum);
  });
})();

/**
 * True-peak level by ITU-R BS.1770-4 Annex 2 (#288), in dBTP: the largest
 * absolute value of the signal over-sampled 4 times, so a peak between two
 * samples is seen. Returns -Infinity for silence.
 */
export function truePeak(
  channels: readonly Float32Array[],
  sampleRate: number,
): number {
  if (channels.length === 0) throw new Error('truePeak: no channel');
  if (!(sampleRate > 0))
    throw new Error(`truePeak: sample rate ${String(sampleRate)}`);
  const length = channels[0]?.length ?? 0;
  if (channels.some((c) => c.length !== length))
    throw new Error('truePeak: channels of different lengths');
  let peak = 0;
  for (const channel of channels) {
    // Past the signal's end by a filter's length, so the last peak is seen.
    for (let n = 0; n < length + TAPS_PER_PHASE; n += 1) {
      for (const phase of INTERPOLATOR) {
        let y = 0;
        for (let k = 0; k < TAPS_PER_PHASE; k += 1) {
          const at = n - k;
          if (at >= 0 && at < length) y += (phase[k] ?? 0) * (channel[at] ?? 0);
        }
        peak = Math.max(peak, Math.abs(y));
      }
    }
  }
  return 20 * Math.log10(peak);
}
