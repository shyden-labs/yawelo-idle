import type { SettingsStore } from './settings-store';

/**
 * Marks `root` (the page's `<html>`) with the player's text size as
 * `data-text-size` and font as `data-font` (`usual` or `readable`), now and
 * on every change (#144 AC1, AC3), so `theme.css` can size and set the text.
 * Returns one unsubscribe for both.
 */
export function markText(
  settings: Pick<SettingsStore, 'subscribeTextSize' | 'subscribeReadableFont'>,
  root: { dataset: DOMStringMap },
): () => void {
  const stopSize = settings.subscribeTextSize((size) => {
    root.dataset.textSize = String(size);
  });
  const stopFont = settings.subscribeReadableFont((on) => {
    root.dataset.font = on ? 'readable' : 'usual';
  });
  return () => {
    stopSize();
    stopFont();
  };
}
