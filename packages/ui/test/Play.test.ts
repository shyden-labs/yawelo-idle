// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { wallMs } from '@yawelo-idle/core';
import Play from '../src/Play.svelte';
import { createSettingsStore } from '../src/settings-store';
import type { PlayDeps } from '../src/play';
import type { CourseId } from '../src/start';
import enId from '../../content/courses/en-id.json' with { type: 'json' };

/**
 * The play screen when its course pack cannot be had (#1510): a dropped
 * download or a pack `readPack` refuses shows a message, announced to screen
 * readers, and a Try again button that fetches again (the industry's error
 * state with a retry: Svelte's `{#await}` catch arm, React error boundaries).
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

function playDeps(loadPack: (course: CourseId) => Promise<unknown>) {
  return {
    loadPack: vi.fn(loadPack),
    audio: { playSfx: vi.fn() },
    lifecycle: { onVisibility: () => () => {}, onPageHide: () => () => {} },
    now: () => wallMs(1_000_000),
    seed: () => 1,
    visible: () => true,
    every: () => () => {},
  } satisfies PlayDeps;
}

function view(play: PlayDeps) {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(Play, {
    target,
    props: {
      course: 'en-id',
      locale: 'en',
      settings: createSettingsStore(memoryStorage()),
      play,
    },
  });
  flushSync();
  return target;
}

async function alertShown(root: HTMLElement): Promise<HTMLElement> {
  let found: HTMLElement | null = null;
  await vi.waitFor(
    () => {
      found = root.querySelector<HTMLElement>('[role="alert"]');
      expect(found).not.toBeNull();
    },
    { timeout: 500, interval: 5 },
  );
  flushSync();
  return found as unknown as HTMLElement;
}

describe('the play screen when its course cannot be had (#1510)', () => {
  it('a failed download shows a message and Try again, with no unhandled rejection', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const root = view(
        playDeps(() => Promise.reject(new TypeError('Failed to fetch'))),
      );
      const alert = await alertShown(root);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect({
        message: alert.textContent.trim().length > 0,
        retry: alert.querySelector('button') !== null,
        game: root.querySelector('section.first'),
        unhandled: unhandled.mock.calls.length,
      }).toEqual({ message: true, retry: true, game: null, unhandled: 0 });
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('a failed download still heads the page with the game name, its one h1 (axe page-has-heading-one)', async () => {
    const root = view(
      playDeps(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await alertShown(root);
    expect(
      [...root.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    ).toEqual(['Yawelo Idle']);
  });

  it('Try again fetches again and, when the pack comes, starts the game', async () => {
    let calls = 0;
    const play = playDeps(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(enId);
    });
    const root = view(play);
    const alert = await alertShown(root);
    alert.querySelector('button')?.click();
    flushSync();
    await vi.waitFor(
      () => {
        expect(root.querySelector('section.first button')).not.toBeNull();
      },
      { timeout: 500, interval: 5 },
    );
    expect({
      fetched: play.loadPack.mock.calls,
      alert: root.querySelector('[role="alert"]'),
    }).toEqual({ fetched: [['en-id'], ['en-id']], alert: null });
  });

  it('a pack readPack refuses shows the same message', async () => {
    const failed = await alertShown(
      view(playDeps(() => Promise.reject(new TypeError('Failed to fetch')))),
    );
    const failedText = failed.textContent.trim();
    if (mounted !== undefined) void unmount(mounted);
    document.body.replaceChildren();
    const refused = await alertShown(
      view(playDeps(() => Promise.resolve({ not: 'a pack' }))),
    );
    expect(refused.textContent.trim()).toBe(failedText);
  });
});

describe('the play screen once its course has come (#130 AC6)', () => {
  it('heads the page with the game name, its one h1, for screen readers alone (axe page-has-heading-one)', async () => {
    const root = view(playDeps(() => Promise.resolve(enId)));
    await vi.waitFor(
      () => {
        expect(root.querySelector('section.first button')).not.toBeNull();
      },
      { timeout: 500, interval: 5 },
    );
    expect(
      [...root.querySelectorAll('h1')].map((h) => ({
        text: h.textContent.trim(),
        hidden: h.classList.contains('visually-hidden'),
      })),
    ).toEqual([{ text: 'Yawelo Idle', hidden: true }]);
  });
});
