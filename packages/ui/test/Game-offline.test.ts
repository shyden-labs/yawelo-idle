// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { wallMs } from '@yawelo-idle/core';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import Game from '../src/Game.svelte';
import type { PlayDeps } from '../src/play';
import { createSettingsStore } from '../src/settings-store';

/**
 * The play screen's own code downloads only after the start (#130 slice
 * d). With no connection that download fails: the game page says so and
 * offers Try again, as the play screen does for its course (#1510).
 */
const screens = vi.hoisted(() => ({
  loadPlay: vi.fn(),
  loadSettings: vi.fn(),
}));
vi.mock('../src/screens', () => screens);
const real =
  await vi.importActual<typeof import('../src/screens')>('../src/screens');

/** Under the 1 s test limit, so a failure names what never appeared. */
const WAIT = { timeout: 500 };

let mounted: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
  screens.loadPlay.mockReset();
  screens.loadSettings.mockReset();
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

function view(locale: 'en' | 'id' = 'en') {
  const play = {
    loadPack: vi.fn(() => Promise.resolve(enId)),
    audio: { playSfx: vi.fn() },
    lifecycle: { onVisibility: () => () => {}, onPageHide: () => () => {} },
    now: () => wallMs(1_000_000),
    seed: () => 1,
    visible: () => true,
    every: () => () => {},
  } satisfies PlayDeps;
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(Game, {
    target,
    props: {
      locale,
      settings: createSettingsStore(memoryStorage()),
      play,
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

async function startOffline(root: HTMLElement) {
  screens.loadPlay.mockRejectedValueOnce(
    new TypeError('Failed to fetch dynamically imported module'),
  );
  (root.querySelector('input[value="en-id"]') as HTMLInputElement).click();
  flushSync();
  button(root, 'Start playing')?.click();
  await vi.waitFor(() => {
    flushSync();
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
  }, WAIT);
}

describe('the play screen’s code that cannot download (#1510)', () => {
  it('says so aloud, with the game’s name and Try again', async () => {
    const root = view();
    await startOffline(root);
    expect(root.querySelector('h1')?.textContent).toBe('Yawelo Idle');
    expect(root.querySelector('[role="alert"] p')?.textContent).toBe(
      'The course could not load. Check your connection and try again.',
    );
    expect(button(root, 'Try again')).toBeDefined();
  });

  it('opens the play screen with Try again once its code comes', async () => {
    const root = view();
    await startOffline(root);
    screens.loadPlay.mockImplementationOnce(real.loadPlay);
    button(root, 'Try again')?.click();
    await vi.waitFor(() => {
      flushSync();
      expect(button(root, 'selamat pagi')).toBeDefined();
    }, WAIT);
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(screens.loadPlay).toHaveBeenCalledTimes(2);
  });
});

/**
 * The Settings dialog's code downloads only when the button is first
 * pressed (#144). With no connection that press says so in the game bar,
 * with Try again, and leaves no error behind (#1536).
 */
async function pressSettingsOffline(root: HTMLElement, label: string) {
  screens.loadSettings.mockRejectedValueOnce(
    new TypeError('Failed to fetch dynamically imported module'),
  );
  button(root, label)?.click();
  await vi.waitFor(() => {
    flushSync();
    expect(root.querySelector('.game-bar [role="alert"]')).not.toBeNull();
  }, WAIT);
}

describe('Settings that cannot download (#1536)', () => {
  it.each([
    {
      locale: 'en',
      open: 'Settings',
      message: 'Settings could not open. Check your connection and try again.',
      retry: 'Try again',
    },
    {
      locale: 'id',
      open: 'Pengaturan',
      message:
        'Pengaturan tidak dapat dibuka. Periksa koneksi Anda dan coba lagi.',
      retry: 'Coba lagi',
    },
  ] as const)(
    'says so in $locale with Try again, leaving no unhandled rejection',
    async ({ locale, open, message, retry }) => {
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      try {
        const root = view(locale);
        await pressSettingsOffline(root, open);
        expect(
          root.querySelector('.game-bar [role="alert"] p')?.textContent,
        ).toBe(message);
        expect(
          root.querySelector('.game-bar [role="alert"] button')?.textContent,
        ).toBe(retry);
        expect(root.querySelector('[role="dialog"]')).toBeNull();
        await new Promise((settled) => setTimeout(settled, 0));
        expect(unhandled).not.toHaveBeenCalled();
      } finally {
        process.off('unhandledRejection', unhandled);
      }
    },
  );

  it('opens Settings with Try again once the dialog’s code comes', async () => {
    const root = view();
    await pressSettingsOffline(root, 'Settings');
    screens.loadSettings.mockImplementationOnce(
      () => import('../src/SettingsDialog.svelte'),
    );
    button(root, 'Try again')?.click();
    await vi.waitFor(() => {
      flushSync();
      expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    }, WAIT);
    expect(root.querySelector('.game-bar [role="alert"]')).toBeNull();
    expect(screens.loadSettings).toHaveBeenCalledTimes(2);
  });
});
