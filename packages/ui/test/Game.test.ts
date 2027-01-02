// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Game from '../src/Game.svelte';
import Play from '../src/Play.svelte';
import type { UiLocale } from '../src/i18n/catalogue';
import { createSettingsStore } from '../src/settings-store';
import type { PlayDeps } from '../src/play';
import type { CourseId } from '../src/start';
import { wallMs } from '@yawelo-idle/core';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import idEn from '../../content/courses/id-en.json' with { type: 'json' };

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

const PACKS: Readonly<Record<CourseId, unknown>> = {
  'en-id': enId,
  'id-en': idEn,
};

/** The play screen's pieces, on a clock the test moves (`clock.at`). */
function playDeps(clock = { at: 1_000_000 }) {
  return {
    loadPack: vi.fn((course: CourseId) => Promise.resolve(PACKS[course])),
    audio: { playSfx: vi.fn() },
    lifecycle: { onVisibility: () => () => {}, onPageHide: () => () => {} },
    now: () => wallMs(clock.at),
    seed: () => 1,
    visible: () => true,
    every: () => () => {},
  } satisfies PlayDeps;
}

function view(locale: UiLocale = 'en') {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(Game, {
    target,
    props: {
      locale,
      settings: createSettingsStore(memoryStorage()),
      play: playDeps(),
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
      props: { locale: 'en', settings, onstart: vi.fn(), play: playDeps() },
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
      props: { locale: 'en', settings, onstart: vi.fn(), play: playDeps() },
    });
    flushSync();
    await unmount(game);
    await settings.setMotion('full');
    expect(document.documentElement.dataset.motion).toBe('system');
  });
});

describe('the game language in Settings (#127 AC1, AC3)', () => {
  function playing(onlocale = vi.fn(), onstart = vi.fn(), onchange = vi.fn()) {
    const target = document.createElement('div');
    document.body.append(target);
    mounted = mount(Game, {
      target,
      props: {
        locale: 'en',
        settings: createSettingsStore(memoryStorage()),
        play: playDeps(),
        onstart,
        onlocale,
        onchange,
      },
    });
    flushSync();
    return { root: target, onlocale, onstart, onchange };
  }

  const pick = (root: HTMLElement, selector: string) => {
    root.querySelector<HTMLInputElement>(selector)?.click();
    flushSync();
  };
  const settingsLanguage = (id: UiLocale) =>
    `[role="dialog"] input[name="settings-locale"][value="${id}"]`;

  it('re-speaks the whole page at once, the dialog staying open where it was', async () => {
    const { root, onlocale } = playing();
    await openSettings(root);
    pick(root, settingsLanguage('id'));
    await tick();
    expect({
      button: button(root, 'Pengaturan') !== undefined,
      screen: root.querySelector('main')?.getAttribute('lang'),
      dialog: root.querySelector('[role="dialog"]')?.getAttribute('lang'),
      told: onlocale.mock.lastCall,
    }).toEqual({ button: true, screen: 'id', dialog: 'id', told: ['id'] });
  });

  it('moves the start screen’s own language choice with it', async () => {
    const { root } = playing();
    await openSettings(root);
    pick(root, settingsLanguage('id'));
    expect(
      root.querySelector<HTMLInputElement>(
        'main input[name="locale"][value="id"]',
      )?.checked,
    ).toBe(true);
  });

  it('keeps a language picked on the start screen when Settings opens', async () => {
    const { root } = playing();
    pick(root, 'main input[name="locale"][value="id"]');
    await openSettings(root, 'Pengaturan');
    expect(
      root.querySelector<HTMLInputElement>(settingsLanguage('id'))?.checked,
    ).toBe(true);
  });

  it('asks for no keeping before the player has started', async () => {
    const { root, onchange } = playing();
    await openSettings(root);
    pick(root, settingsLanguage('id'));
    expect(onchange).not.toHaveBeenCalled();
  });

  it('after the start, hands the changed choice on to be kept with its course', async () => {
    const { root, onstart, onchange } = playing();
    pick(root, 'main input[name="course"][value="en-id"]');
    button(root, 'Start playing')?.click();
    flushSync();
    await openSettings(root);
    pick(root, settingsLanguage('id'));
    expect({
      started: onstart.mock.calls,
      changed: onchange.mock.calls,
    }).toEqual({
      started: [[{ course: 'en-id', locale: 'en' }]],
      changed: [[{ course: 'en-id', locale: 'id' }]],
    });
  });

  it('hands a change on to be kept with the course an earlier launch kept', async () => {
    const onchange = vi.fn();
    const target = document.createElement('div');
    document.body.append(target);
    mounted = mount(Game, {
      target,
      props: {
        locale: 'id',
        kept: { course: 'id-en', locale: 'id' },
        settings: createSettingsStore(memoryStorage()),
        play: playDeps(),
        onstart: vi.fn(),
        onchange,
      },
    });
    flushSync();
    await openSettings(target, 'Pengaturan');
    pick(target, settingsLanguage('en'));
    expect(onchange.mock.calls).toEqual([[{ course: 'id-en', locale: 'en' }]]);
  });
});

describe('the play screen after the start (#130 slice d)', () => {
  // The game page fetches the play screen only after the start. Loading
  // the module here first keeps its one-off compile out of each case's
  // wait, so a case waits only on the screen's own promises.
  beforeAll(async () => {
    await import('../src/Play.svelte');
  });

  function starting(course: CourseId, locale: UiLocale) {
    const clock = { at: 1_000_000 };
    const play = playDeps(clock);
    const target = document.createElement('div');
    document.body.append(target);
    mounted = mount(Game, {
      target,
      props: {
        locale,
        settings: createSettingsStore(memoryStorage()),
        onstart: vi.fn(),
        play,
      },
    });
    flushSync();
    const fetchedBefore = play.loadPack.mock.calls.length;
    target
      .querySelector<HTMLInputElement>(
        `main input[name="course"][value="${course}"]`,
      )
      ?.click();
    flushSync();
    target.querySelector<HTMLButtonElement>('main button')?.click();
    flushSync();
    return { root: target, clock, play, fetchedBefore };
  }

  const card = async (root: HTMLElement): Promise<HTMLButtonElement> => {
    let found: HTMLButtonElement | null = null;
    await vi.waitFor(
      () => {
        found = root.querySelector<HTMLButtonElement>('section.first button');
        expect(found).not.toBeNull();
      },
      { timeout: 500, interval: 5 },
    );
    flushSync();
    return found as unknown as HTMLButtonElement;
  };

  it.each([
    ['en-id', 'en', 'selamat pagi', 'id', 'Understanding'],
    ['id-en', 'id', 'good morning', 'en', 'Pemahaman'],
  ] as const)(
    '%s: fetches the pack only at the start, shows its first phrase in place of the start screen, and its taps reach the first encounter',
    async (course, locale, phrase, lang, understanding) => {
      const { root, clock, play, fetchedBefore } = starting(course, locale);
      const tapped = await card(root);
      const beforeTaps = {
        fetchedBefore,
        fetched: play.loadPack.mock.calls,
        phrase: tapped.textContent.trim().toLowerCase().startsWith(phrase),
        lang: root.querySelector('section.first [lang]')?.getAttribute('lang'),
        startScreen: root.querySelector('input[name="course"]'),
        understanding: root
          .querySelector('[data-currency="understanding"] dt')
          ?.textContent.trim(),
        encounters: root.querySelector('[data-unfold="encounters"]'),
      };
      // 10 Understanding at 0.25 a tap, each tap 100 ms apart (the cap).
      for (let taps = 0; taps < 40; taps += 1) {
        clock.at += 100;
        tapped.click();
        flushSync();
      }
      expect({
        ...beforeTaps,
        sounds: play.audio.playSfx.mock.calls.length,
        encountersAfter:
          root.querySelector('[data-unfold="encounters"]') !== null,
      }).toEqual({
        fetchedBefore: 0,
        fetched: [[course]],
        phrase: true,
        lang,
        startScreen: null,
        understanding,
        encounters: null,
        sounds: 40,
        encountersAfter: true,
      });
    },
  );
});

describe('the play screen closed before its course arrives (#130 slice d)', () => {
  it('starts no game when the screen is gone before the pack loads', async () => {
    let deliver: (pack: unknown) => void = () => {};
    const play = {
      ...playDeps(),
      loadPack: vi.fn(
        () =>
          new Promise<unknown>((resolve) => {
            deliver = resolve;
          }),
      ),
      seed: vi.fn(() => 1),
      every: vi.fn(() => () => {}),
    } satisfies PlayDeps;
    const target = document.createElement('div');
    document.body.append(target);
    const screen = mount(Play, {
      target,
      props: {
        course: 'en-id',
        locale: 'en',
        settings: createSettingsStore(memoryStorage()),
        play,
      },
    });
    flushSync();
    await unmount(screen);
    deliver(PACKS['en-id']);
    await tick();
    await Promise.resolve();
    expect(play.loadPack).toHaveBeenCalledTimes(1);
    expect(play.seed).not.toHaveBeenCalled();
    expect(play.every).not.toHaveBeenCalled();
    expect(target.innerHTML).toBe('');
  });
});

describe('the text marks (#144 AC1, AC3)', () => {
  afterEach(() => {
    delete document.documentElement.dataset.textSize;
    delete document.documentElement.dataset.font;
  });

  it('marks <html> with the text size and font, and follows a change', async () => {
    const settings = createSettingsStore(memoryStorage());
    const target = document.createElement('div');
    document.body.append(target);
    mounted = mount(Game, {
      target,
      props: { locale: 'en', settings, onstart: vi.fn(), play: playDeps() },
    });
    flushSync();
    const root = document.documentElement.dataset;
    const first = { size: root.textSize, font: root.font };
    await settings.setTextSize(175);
    await settings.setReadableFont(true);
    flushSync();
    expect({ first, after: { size: root.textSize, font: root.font } }).toEqual({
      first: { size: '100', font: 'usual' },
      after: { size: '175', font: 'readable' },
    });
  });

  it('stops following once the game is gone', async () => {
    const settings = createSettingsStore(memoryStorage());
    const target = document.createElement('div');
    document.body.append(target);
    const game = mount(Game, {
      target,
      props: { locale: 'en', settings, onstart: vi.fn(), play: playDeps() },
    });
    flushSync();
    await unmount(game);
    await settings.setTextSize(200);
    await settings.setReadableFont(true);
    const root = document.documentElement.dataset;
    expect({ size: root.textSize, font: root.font }).toEqual({
      size: '100',
      font: 'usual',
    });
  });
});
