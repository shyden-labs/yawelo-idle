// @vitest-environment jsdom
import type {
  DesktopBridge,
  DesktopRequest,
  PlatformStorage,
} from '@yawelo-idle/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// #1499: the page's modules, loaded once while the file is collected, where
// no 1 s test limit runs. Without them the first test paid their cold load
// (175 of its 183 ms in a full unit run) and timed out at 1037 ms under load.
// load() still resets the modules and runs the page anew in every test.
import 'svelte';
import '@yawelo-idle/ui/start';

/**
 * The browser's storage, stood in by a Map that outlives a page load, as
 * IndexedDB does. jsdom's Uint8Array is not Node's, so the platform's real
 * IndexedDB store reads every value back as none here (measured on #127);
 * the real store is the Playwright journey's (tests/web/game.spec.ts).
 */
const browser = vi.hoisted(() => ({
  held: new Map<string, Uint8Array>(),
  refuses: false,
}));

vi.mock('@yawelo-idle/platform', () => {
  const refused = (): Promise<never> =>
    Promise.reject(new DOMException('storage blocked', 'SecurityError'));
  const storage: PlatformStorage = {
    get: (key) =>
      browser.refuses ? refused() : Promise.resolve(browser.held.get(key)),
    set: (key, bytes) => {
      if (browser.refuses) return refused();
      browser.held.set(key, bytes);
      return Promise.resolve();
    },
    delete: (key) => {
      browser.held.delete(key);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...browser.held.keys()].sort()),
  };
  const lifecycle = {
    onVisibility: () => () => {},
    onPageHide: () => () => {},
  };
  const audio = { playSfx: () => {} };
  return { webPlatform: () => ({ storage, lifecycle, audio }) };
});

/** Svelte's flush, from the same fresh copy of Svelte the page loaded. */
let flushSync: () => void = () => {
  throw new Error('load the page first');
};

/**
 * Takes the loaded page down, with the same fresh copy of Svelte that
 * mounted it, so nothing it started (the play screen it fetches after the
 * start) lands in the next test's copy.
 */
let unload: () => void = () => {};

/** Loads the game page's entry afresh, as a page load would. */
const load = async (): Promise<void> => {
  unload();
  vi.resetModules();
  const svelte = await import('svelte');
  ({ flushSync } = svelte);
  const mounted = (await import('./game')).default;
  unload = () => {
    void svelte.unmount(mounted);
    unload = () => {};
  };
};

/** A fresh browser's storage, empty, as a first launch has. */
const freshStorage = (): void => {
  browser.held.clear();
  browser.refuses = false;
};

/** Opens the page again on the same storage, as a later launch would. */
const page = (language: string): void => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  document.documentElement.lang = '';
  document.body.innerHTML = '<div id="app"></div>';
};

const choose = (name: string, value: string): void => {
  const input = document.querySelector<HTMLInputElement>(
    `input[name="${name}"][value="${value}"]`,
  );
  if (input === null) throw new Error(`no ${name} choice ${value}`);
  input.click();
  flushSync();
};

/** Waits until the page has stored the player's choice. */
const choiceStored = async (): Promise<void> => {
  await vi.waitFor(() => {
    expect(browser.held.get('start-choice')).toBeDefined();
  }, 500);
};

const start = (): void => {
  document.querySelector<HTMLButtonElement>('#app main button')?.click();
  flushSync();
};

beforeEach(freshStorage);

afterEach(() => {
  unload();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('the game page at /play/game/ (#127)', () => {
  it('opens the first-launch screen in English for a browser that is not Indonesian', async () => {
    page('en-GB');
    await load();
    expect(document.documentElement.lang).toBe('en');
    expect(document.querySelector('#app legend')?.textContent).toBe(
      'What do you want to learn?',
    );
  });

  it('opens it in Indonesian for an Indonesian browser', async () => {
    page('id-ID');
    await load();
    expect(document.documentElement.lang).toBe('id');
    expect(document.querySelector('#app legend')?.textContent).toBe(
      'Apa yang ingin Anda pelajari?',
    );
  });

  it('sets the page’s language to the one chosen when the player starts', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    document.querySelector<HTMLButtonElement>('#app main button')?.click();
    flushSync();
    expect(document.documentElement.lang).toBe('id');
  });

  it('follows the language the screen speaks before the player starts (AC3)', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    expect(document.documentElement.lang).toBe('id');
    choose('locale', 'en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens a later launch in the language the player chose (AC1)', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    start();
    await choiceStored();

    page('en-GB');
    await load();
    expect(document.documentElement.lang).toBe('id');
    expect(document.querySelector('#app legend')?.textContent).toBe(
      'Apa yang ingin Anda pelajari?',
    );
  });

  it('opens a later launch in English when the player chose it in an Indonesian browser', async () => {
    page('id-ID');
    await load();
    choose('locale', 'en');
    choose('course', 'id-en');
    start();
    await choiceStored();

    page('id-ID');
    await load();
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens a later launch in the language changed in Settings after the start (AC1)', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    start();
    await choiceStored();
    [...document.querySelectorAll('button')]
      .find((found) => found.textContent.trim() === 'Pengaturan')
      ?.click();
    await vi.waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    }, 500);
    flushSync();
    choose('settings-locale', 'en');
    await vi.waitFor(() => {
      const kept = browser.held.get('start-choice');
      expect(kept && JSON.parse(new TextDecoder().decode(kept))).toEqual({
        course: 'id-en',
        locale: 'en',
      });
    }, 500);

    page('en-GB');
    await load();
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps a language changed in Settings at a later launch, before the player starts again (AC1)', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    start();
    await choiceStored();

    page('en-GB');
    await load();
    [...document.querySelectorAll('button')]
      .find((found) => found.textContent.trim() === 'Pengaturan')
      ?.click();
    await vi.waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    }, 500);
    flushSync();
    choose('settings-locale', 'en');
    await vi.waitFor(() => {
      const kept = browser.held.get('start-choice');
      expect(kept && JSON.parse(new TextDecoder().decode(kept))).toEqual({
        course: 'id-en',
        locale: 'en',
      });
    }, 500);

    page('en-GB');
    await load();
    expect(document.querySelector('#app legend')?.textContent).toBe(
      'What do you want to learn?',
    );
  });

  it('still opens the first-launch screen, and starts, when the browser refuses storage', async () => {
    page('en-GB');
    browser.refuses = true;
    await load();
    expect(document.documentElement.lang).toBe('en');
    expect(document.querySelector('#app legend')?.textContent).toBe(
      'What do you want to learn?',
    );
    choose('course', 'en-id');
    start();
    await Promise.resolve();
    expect(browser.held.size).toBe(0);
  });

  it('refuses a page with no #app element, naming it', async () => {
    page('en-GB');
    document.body.innerHTML = '';
    await expect(load()).rejects.toThrow(/no #app element/);
  });
});

/**
 * The break reminder runs over the game (#1415 AC1, AC4): after an hour in
 * front, in the language the screen speaks, unless the stored settings
 * switch it off; a browser that refuses storage still gets it.
 */
describe('the break reminder on the game page (#1415)', () => {
  const HOUR = 60 * 60 * 1000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Moves the fake clock on by `ms`, then lets the screen catch up. */
  const play = (ms: number): void => {
    vi.advanceTimersByTime(ms);
    flushSync();
  };

  const reminder = (): Element | null =>
    document.querySelector('[role="alertdialog"]');

  it('shows the reminder after an hour, in the language the screen speaks', async () => {
    page('en-GB');
    await load();
    choose('course', 'id-en');
    play(HOUR - 1000);
    const before = reminder();
    play(1000);
    expect({ before, lang: reminder()?.getAttribute('lang') }).toEqual({
      before: null,
      lang: 'id',
    });
  });

  it('shows no reminder when the stored settings switch it off', async () => {
    page('en-GB');
    browser.held.set(
      'settings',
      new TextEncoder().encode('{"notation":"short","breakReminder":false}'),
    );
    await load();
    play(3 * HOUR);
    expect(reminder()).toBeNull();
  });

  it('still shows the reminder when the browser refuses storage', async () => {
    page('en-GB');
    browser.refuses = true;
    await load();
    play(HOUR);
    expect(reminder()?.getAttribute('lang')).toBe('en');
  });
});

describe('the play screen on the game page (#130 slice d)', () => {
  it.each([
    ['en-id', 'selamat pagi', 'id'],
    ['id-en', 'good morning', 'en'],
  ] as const)(
    '%s: after the start, shows the course’s first phrase in place of the start screen',
    async (course, phrase, lang) => {
      page('en-GB');
      await load();
      choose('course', course);
      start();
      let card: HTMLButtonElement | null = null;
      await vi.waitFor(() => {
        card = document.querySelector<HTMLButtonElement>(
          '#app section.first button',
        );
        expect(card).not.toBeNull();
      }, 500);
      flushSync();
      expect({
        phrase: (card as unknown as HTMLButtonElement).textContent
          .trim()
          .toLowerCase()
          .startsWith(phrase),
        lang: document
          .querySelector('#app section.first [lang]')
          ?.getAttribute('lang'),
        startScreen: document.querySelector('#app input[name="course"]'),
      }).toEqual({ phrase: true, lang, startScreen: null });
    },
  );
});

describe('the game page inside the desktop shell (#257 AC1)', () => {
  /** What the shell's main process holds, and every request it was sent. */
  const shell = { held: new Map<string, Uint8Array>(), sent: [] as unknown[] };

  /** A stand-in for the preload's `window.yaweloDesktop`. */
  const bridge: DesktopBridge = {
    shell: 'electron',
    invoke: ((request: DesktopRequest) => {
      shell.sent.push(request);
      switch (request.channel) {
        case 'storage.get':
          return Promise.resolve(shell.held.get(request.key));
        case 'storage.set':
          shell.held.set(request.key, request.bytes);
          return Promise.resolve(undefined);
        case 'storage.delete':
          shell.held.delete(request.key);
          return Promise.resolve(undefined);
        case 'storage.keys':
          return Promise.resolve([...shell.held.keys()].sort());
        default:
          return Promise.resolve({ done: true });
      }
    }) as DesktopBridge['invoke'],
    onEvent: () => () => {},
  };

  beforeEach(() => {
    shell.held.clear();
    shell.sent.length = 0;
    Object.defineProperty(window, 'yaweloDesktop', {
      value: bridge,
      configurable: true,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'yaweloDesktop');
  });

  it('keeps the player’s choice in the shell, not the browser, and opens a later launch with it', async () => {
    page('en-GB');
    await load();
    expect(shell.sent).toContainEqual({
      channel: 'storage.get',
      key: 'start-choice',
    });
    choose('course', 'id-en');
    start();
    await vi.waitFor(() => {
      expect(shell.held.get('start-choice')).toBeDefined();
    }, 500);
    expect(browser.held.size).toBe(0);

    page('en-GB');
    await load();
    expect(document.documentElement.lang).toBe('id');
  });
});
