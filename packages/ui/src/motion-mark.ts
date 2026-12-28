import type { SettingsStore } from './settings-store';

/**
 * Marks `root` (the page's `<html>`) with the player's motion setting as
 * `data-motion`, now and on every change (#144 AC2), so `theme.css` can stop
 * or keep the motion tokens whatever the device prefers. Returns the
 * unsubscribe.
 */
export function markMotion(
  settings: Pick<SettingsStore, 'subscribeMotion'>,
  root: { dataset: DOMStringMap },
): () => void {
  void settings;
  void root;
  throw new Error('markMotion: not built yet (#144 AC2)');
}
