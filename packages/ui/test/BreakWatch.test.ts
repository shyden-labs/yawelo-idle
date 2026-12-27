// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import BreakWatch from '../src/BreakWatch.svelte';
import { BREAK_AFTER_MS } from '../src/break-clock';
import { createSettingsStore, type SettingsStore } from '../src/settings-store';

/**
 * The break watch (#1415 AC1, AC2, AC4; Komdigi AD01): it counts play time
 * only while the game is in front, shows the reminder after an hour of it,
 * starts the hour again when the player carries on, and never shows the
 * reminder while it is switched off in Settings. The clock is Vitest's fake
 * one, and the page's visibility is set as the browser would report it.
 */
const MINUTE = 60 * 1000;

let mounted: ReturnType<typeof mount> | undefined;
let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
});

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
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

function view(settings: SettingsStore = createSettingsStore(memoryStorage())) {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(BreakWatch, { target, props: { locale: 'en', settings } });
  flushSync();
  return { root: target, settings };
}

/** Moves the fake clock on by `ms`, then lets the screen catch up. */
function play(ms: number): void {
  vi.advanceTimersByTime(ms);
  flushSync();
}

/** The page goes to the back or comes to the front, as the browser says. */
function setShown(shown: boolean): void {
  visibility = shown ? 'visible' : 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  flushSync();
}

const reminder = (root: HTMLElement): Element | null =>
  root.querySelector('[role="alertdialog"]');

describe('the break watch', () => {
  it('shows no reminder before an hour in front, and shows it once the hour is up (AC1)', () => {
    const { root } = view();
    play(BREAK_AFTER_MS - MINUTE);
    const before = reminder(root);
    play(MINUTE);
    expect({ before, after: reminder(root) !== null }).toEqual({
      before: null,
      after: true,
    });
  });

  it('counts no time while the game is hidden (AC2)', () => {
    const { root } = view();
    play(30 * MINUTE);
    setShown(false);
    play(3 * BREAK_AFTER_MS);
    setShown(true);
    play(29 * MINUTE);
    const atFiftyNine = reminder(root);
    play(MINUTE);
    expect({ atFiftyNine, atSixty: reminder(root) !== null }).toEqual({
      atFiftyNine: null,
      atSixty: true,
    });
  });

  it('starts the hour again when the player carries on (AC2)', () => {
    const { root } = view();
    play(BREAK_AFTER_MS);
    root.querySelector('button')?.click();
    flushSync();
    const dismissed = reminder(root);
    play(BREAK_AFTER_MS - MINUTE);
    const nearlyAgain = reminder(root);
    play(MINUTE);
    expect({
      dismissed,
      nearlyAgain,
      again: reminder(root) !== null,
    }).toEqual({ dismissed: null, nearlyAgain: null, again: true });
  });

  it('never shows the reminder while it is switched off in Settings (AC4)', async () => {
    const settings = createSettingsStore(memoryStorage());
    await settings.setBreakReminder(false);
    const { root } = view(settings);
    play(5 * BREAK_AFTER_MS);
    expect(reminder(root)).toBeNull();
  });

  it('takes the reminder away when it is switched off while showing (AC4)', async () => {
    const { root, settings } = view();
    play(BREAK_AFTER_MS);
    const shownFirst = reminder(root) !== null;
    await settings.setBreakReminder(false);
    flushSync();
    expect({ shownFirst, after: reminder(root) }).toEqual({
      shownFirst: true,
      after: null,
    });
  });

  it('stops its timer and its visibility listener when it is removed', () => {
    const removed = vi.spyOn(document, 'removeEventListener');
    view();
    const timersBefore = vi.getTimerCount();
    if (mounted !== undefined) void unmount(mounted);
    mounted = undefined;
    flushSync();
    expect({
      timersBefore: timersBefore > 0,
      timersAfter: vi.getTimerCount(),
      listener: removed.mock.calls.some(
        ([type]) => type === 'visibilitychange',
      ),
    }).toEqual({ timersBefore: true, timersAfter: 0, listener: true });
  });
});
