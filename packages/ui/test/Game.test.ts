// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Game from '../src/Game.svelte';
import type { UiLocale } from '../src/i18n/catalogue';
import { createSettingsStore } from '../src/settings-store';

/**
 * The game page's Settings button (#144 slice 1): a labelled button over
 * every screen (WCAG 2.2 SC 2.5.3 Label in Name, SC 3.2.3 Consistent
 * Navigation) that opens the Settings dialog, fetched only when first
 * opened, and takes the keyboard back when the dialog closes.
 */

let mounted: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

function memoryStorage(): PlatformStorage {
  const held = new Map<string, Uint8Array>();
  return {
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, bytes) => {
      held.set(key, bytes);
      return Promise.resolve();
    },
    delete: (key) => {
      held.delete(key);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...held.keys()]),
  };
}

function view(locale: UiLocale = 'en') {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(Game, {
    target,
    props: {
      locale,
      settings: createSettingsStore(memoryStorage()),
      onstart: vi.fn(),
    },
  });
  flushSync();
  return target;
}

const button = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll('button')].find(
    (found) => found.textContent.trim() === label,
  );

/** Presses the Settings button and waits for the dialog it fetches. */
async function openSettings(root: HTMLElement, label = 'Settings') {
  button(root, label)?.click();
  await vi.waitFor(
    () => {
      expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    },
    { timeout: 500, interval: 5 },
  );
  flushSync();
}

describe('the Settings button (#144 slice 1)', () => {
  it.each([
    ['en', 'Settings'],
    ['id', 'Pengaturan'],
  ] as const)(
    'is labelled in the screen’s language (%s: “%s”)',
    (locale, label) => {
      const root = view(locale);
      expect(button(root, label)).toBeDefined();
    },
  );

  it('shows no dialog until it is pressed', () => {
    const root = view();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('opens the Settings dialog in the screen’s language', async () => {
    const root = view('id');
    await openSettings(root, 'Pengaturan');
    expect(root.querySelector('[role="dialog"]')?.getAttribute('lang')).toBe(
      'id',
    );
  });

  it('closes the dialog with Done and gives the keyboard back to the button', async () => {
    const root = view();
    await openSettings(root);
    button(root, 'Done')?.click();
    flushSync();
    await tick();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button(root, 'Settings'));
  });

  it('opens again after closing, without fetching twice', async () => {
    const root = view();
    await openSettings(root);
    button(root, 'Done')?.click();
    flushSync();
    await openSettings(root);
    expect(root.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });
});

describe('the motion mark (#144 AC2)', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion;
  });

  it('marks <html> with the motion setting, and follows a change', async () => {
    const settings = createSettingsStore(memoryStorage());
    const target = document.createElement('div');
    document.body.append(target);
    mounted = mount(Game, {
      target,
      props: { locale: 'en', settings, onstart: vi.fn() },
    });
    flushSync();
    const first = document.documentElement.dataset.motion;
    await settings.setMotion('reduce');
    flushSync();
    expect({ first, after: document.documentElement.dataset.motion }).toEqual({
      first: 'system',
      after: 'reduce',
    });
  });

  it('stops following once the game is gone', async () => {
    const settings = createSettingsStore(memoryStorage());
    const target = document.createElement('div');
    document.body.append(target);
    const game = mount(Game, {
      target,
      props: { locale: 'en', settings, onstart: vi.fn() },
    });
    flushSync();
    await unmount(game);
    await settings.setMotion('full');
    expect(document.documentElement.dataset.motion).toBe('system');
  });
});
