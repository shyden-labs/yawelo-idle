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
  return settings.subscribeMotion((motion) => {
    root.dataset.motion = motion;
  });
}
