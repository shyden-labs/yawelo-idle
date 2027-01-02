import type { SettingsStore } from './settings-store';

/**
 * Marks `root` (the page's `<html>`) with the player's text size as
 * `data-text-size` and font as `data-font` (`usual` or `readable`), now and
 * on every change (#144 AC1, AC3), so `theme.css` can size and set the text.
 * Returns one unsubscribe for both.
 */
export function markText(
  _settings: Pick<SettingsStore, 'subscribeTextSize' | 'subscribeReadableFont'>,
  _root: { dataset: DOMStringMap },
): () => void {
  throw new Error('not built yet (#144)');
}
