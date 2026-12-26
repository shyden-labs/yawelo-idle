/** A piece of on-screen text written into a component instead of read from the catalogue. */
export interface RawText {
  readonly line: number;
  readonly text: string;
}

/** Every raw on-screen text in a Svelte component's markup (#127 AC2). */
export function rawText(_source: string): RawText[] {
  throw new Error('rawText: not written yet');
}
