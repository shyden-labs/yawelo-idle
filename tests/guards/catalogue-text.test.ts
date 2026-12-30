import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { committableFiles } from '../unit/tracked-files';
import { rawText } from './raw-text';

/**
 * Every word the game shows comes from the UI catalogue (#127 AC2; spec
 * §6.3: "every string is a catalogue key"). The guard parses each game
 * component with Svelte's own parser and refuses text written into the
 * markup: a text node, a `{'string'}` tag, or a static value in an
 * attribute a person reads or hears (alt, title, placeholder, aria-*,
 * label). Text inside `<script>` and `<style>` is not markup and is not
 * judged here; a catalogue key is the only way a component shows words.
 */

/** Written out, so each component gets its own test; the first test checks it against git. */
const COMPONENTS = [
  'packages/ui/src/BreakReminder.svelte',
  'packages/ui/src/BreakWatch.svelte',
  'packages/ui/src/FirstScreen.svelte',
  'packages/ui/src/Game.svelte',
  'packages/ui/src/LoadFailed.svelte',
  'packages/ui/src/Motif.svelte',
  'packages/ui/src/Play.svelte',
  'packages/ui/src/SaveNotice.svelte',
  'packages/ui/src/SettingsDialog.svelte',
  'packages/ui/src/Shell.svelte',
  'packages/ui/src/ShownNum.svelte',
  'packages/ui/src/StartScreen.svelte',
  'packages/ui/src/Unfolding.svelte',
] as const;

const lines = (found: ReturnType<typeof rawText>): string[] =>
  found.map(({ line, text }) => `${String(line)}: ${text}`);

describe('the game components judged', () => {
  it('are every component under packages/ui/src', () => {
    const derived = committableFiles(['*.svelte'])
      .filter((path) => path.startsWith('packages/ui/src/'))
      .sort();
    expect(derived).toEqual([...COMPONENTS].sort());
  });
});

describe.each(COMPONENTS)('%s', (path) => {
  it('shows no text that is not from the catalogue', () => {
    expect(lines(rawText(readFileSync(path, 'utf8')))).toEqual([]);
  });
});
