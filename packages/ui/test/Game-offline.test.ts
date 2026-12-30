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
const screens = vi.hoisted(() => ({ loadPlay: vi.fn() }));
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

function view() {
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
      locale: 'en',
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
      expect(button(root, 'good morning')).toBeDefined();
    }, WAIT);
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(screens.loadPlay).toHaveBeenCalledTimes(2);
  });
});
