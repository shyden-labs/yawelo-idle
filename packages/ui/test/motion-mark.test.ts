import { describe, expect, it } from 'vitest';
import { markMotion } from '../src/motion-mark';
import { createSettingsStore } from '../src/settings-store';
import type { PlatformStorage } from '@yawelo-idle/platform';

/** A storage that keeps nothing: these tests read the mark, not the save. */
const nowhere: PlatformStorage = {
  get: () => Promise.resolve(undefined),
  set: () => Promise.resolve(),
  delete: () => Promise.resolve(),
  keys: () => Promise.resolve([]),
};

describe('the motion mark on <html> (#144 AC2)', () => {
  it('marks system at once, before the player picks', () => {
    const root = { dataset: {} as DOMStringMap };
    markMotion(createSettingsStore(nowhere), root);
    expect(root.dataset.motion).toBe('system');
  });

  it.each(['reduce', 'full', 'system'] as const)(
    'follows a change to %s',
    async (motion) => {
      const settings = createSettingsStore(nowhere);
      const root = { dataset: {} as DOMStringMap };
      markMotion(settings, root);
      await settings.setMotion(motion === 'system' ? 'reduce' : 'full');
      await settings.setMotion(motion);
      expect(root.dataset.motion).toBe(motion);
    },
  );

  it('stops following once unmarked', async () => {
    const settings = createSettingsStore(nowhere);
    const root = { dataset: {} as DOMStringMap };
    markMotion(settings, root)();
    await settings.setMotion('reduce');
    expect(root.dataset.motion).toBe('system');
  });
});
