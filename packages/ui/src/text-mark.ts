import type { SettingsStore } from './settings-store';

/**
 * Marks `root` (the page's `<html>`) with the player's text size as
 * `data-text-size` and font as `data-font` (`usual` or `readable`), now and
 * on every change (#144 AC1, AC3), so `theme.css` can size and set the text.
 * The Easier-to-read font's @font-face is loaded by `loadFont` the first
 * time the font is on, so the first paint never carries it (#123 AC4's
 * budget). Returns one unsubscribe for both.
 */
export function markText(
  settings: Pick<SettingsStore, 'subscribeTextSize' | 'subscribeReadableFont'>,
  root: { dataset: DOMStringMap },
  loadFont: () => unknown = () =>
    import('@fontsource/atkinson-hyperlegible-next/latin-400.css'),
): () => void {
  let fontLoaded = false;
  const stopSize = settings.subscribeTextSize((size) => {
    root.dataset.textSize = String(size);
  });
  const stopFont = settings.subscribeReadableFont((on) => {
    if (on && !fontLoaded) {
      fontLoaded = true;
      void loadFont();
    }
    root.dataset.font = on ? 'readable' : 'usual';
  });
  return () => {
    stopSize();
    stopFont();
  };
}
