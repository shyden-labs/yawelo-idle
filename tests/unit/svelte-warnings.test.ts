import { describe, expect, it } from 'vitest';
import { svelteWarningIn } from './svelte-warnings.ts';

/** Which messages are Svelte's warnings (#1303). */
describe('a Svelte warning', () => {
  it.each([
    [
      ['%c[svelte] flush_sync_ignored\n%cIn Svelte 6…', 'bold', ''],
      'flush_sync_ignored',
    ],
    [
      ['https://svelte.dev/e/state_snapshot_uncloneable'],
      'state_snapshot_uncloneable',
    ],
  ])('is read from %j', (args, code) => {
    expect(svelteWarningIn(args)).toBe(code);
  });

  it.each([
    [['a warning of our own']],
    [[new Error('[svelte] not a string')]],
    [[]],
  ])('is not found in %j', (args) => {
    expect(svelteWarningIn(args)).toBeUndefined();
  });
});
