import { describe, expect, it, vi } from 'vitest';
import { markText } from '../src/text-mark';
import { createSettingsStore } from '../src/settings-store';
import type { PlatformStorage } from '@yawelo-idle/platform';

/** A storage that keeps nothing: these tests read the mark, not the save. */
const nowhere: PlatformStorage = {
  get: () => Promise.resolve(undefined),
  set: () => Promise.resolve(),
  delete: () => Promise.resolve(),
  keys: () => Promise.resolve([]),
};

describe('the text marks on <html> (#144 AC1, AC3)', () => {
  it('marks 100% and the usual font at once, before the player picks', () => {
    const root = { dataset: {} as DOMStringMap };
    markText(createSettingsStore(nowhere), root);
    expect({
      textSize: root.dataset.textSize,
      font: root.dataset.font,
    }).toEqual({ textSize: '100', font: 'usual' });
  });

  it.each([125, 150, 175, 200, 100] as const)(
    'follows a text size change to %s%',
    async (size) => {
      const settings = createSettingsStore(nowhere);
      const root = { dataset: {} as DOMStringMap };
      markText(settings, root);
      await settings.setTextSize(size === 100 ? 200 : 100);
      await settings.setTextSize(size);
      expect(root.dataset.textSize).toBe(String(size));
    },
  );

  it.each([
    [true, 'readable'],
    [false, 'usual'],
  ] as const)('marks the font %s as %s', async (on, mark) => {
    const settings = createSettingsStore(nowhere);
    const root = { dataset: {} as DOMStringMap };
    markText(settings, root);
    await settings.setReadableFont(!on);
    await settings.setReadableFont(on);
    expect(root.dataset.font).toBe(mark);
  });

  it('stops following both once unmarked', async () => {
    const settings = createSettingsStore(nowhere);
    const root = { dataset: {} as DOMStringMap };
    markText(settings, root)();
    await settings.setTextSize(200);
    await settings.setReadableFont(true);
    expect({
      textSize: root.dataset.textSize,
      font: root.dataset.font,
    }).toEqual({ textSize: '100', font: 'usual' });
  });

  // The Easier-to-read font's @font-face is kept out of the first paint
  // (the 20,800 B budget, #123 AC4): it loads only once the font is on.
  it('loads the font only when the player turns it on, and only once', async () => {
    const settings = createSettingsStore(nowhere);
    const root = { dataset: {} as DOMStringMap };
    const loadFont = vi.fn();
    markText(settings, root, loadFont);
    expect(loadFont).not.toHaveBeenCalled();
    await settings.setReadableFont(true);
    await settings.setReadableFont(false);
    await settings.setReadableFont(true);
    expect(loadFont).toHaveBeenCalledOnce();
  });
});
