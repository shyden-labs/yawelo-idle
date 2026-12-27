/** The audio intake (#288). Stub: the tests run red before it is written. */
export interface LoudnessRules {
  music: { target: number; tolerance: number };
  sfx: { min: number; max: number } | null;
}
export const LOUDNESS: LoudnessRules = {
  music: { target: 0, tolerance: 0 },
  sfx: { min: 0, max: 0 },
};
export function auditAudio(
  _manifest: readonly unknown[],
  _files: readonly string[],
): string[] {
  throw new Error('not written yet');
}
export function judgeLoudness(
  _entry: unknown,
  _measured: number,
  _rules: LoudnessRules = LOUDNESS,
): string[] {
  throw new Error('not written yet');
}
