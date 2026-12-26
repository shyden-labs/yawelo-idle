// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Svelte's flush, from the same fresh copy of Svelte the page loaded. */
let flushSync: () => void = () => {
  throw new Error('load the page first');
};

/** Loads the game page's entry afresh, as a page load would. */
const load = async (): Promise<void> => {
  vi.resetModules();
  ({ flushSync } = await import('svelte'));
  await import('./game');
};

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

afterEach(() => {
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
    document.querySelector<HTMLButtonElement>('#app button')?.click();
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

  it('refuses a page with no #app element, naming it', async () => {
    page('en-GB');
    document.body.innerHTML = '';
    await expect(load()).rejects.toThrow(/no #app element/);
  });
});
