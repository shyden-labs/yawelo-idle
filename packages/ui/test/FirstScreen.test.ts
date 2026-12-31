// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import FirstScreen from '../src/FirstScreen.svelte';
import { REVEAL_MS } from '../src/first-screen';

const PHRASE = {
  id: 'selamat-pagi',
  target: 'selamat pagi',
  translation: 'good morning',
};

let mounted: ReturnType<typeof mount> | undefined;

interface Seen {
  readonly root: HTMLElement;
  readonly ontap: ReturnType<typeof vi.fn>;
  readonly playSfx: ReturnType<typeof vi.fn>;
}

const view = (): Seen => {
  const root = document.createElement('div');
  document.body.append(root);
  const ontap = vi.fn();
  const playSfx = vi.fn();
  mounted = mount(FirstScreen, {
    target: root,
    props: { phrase: PHRASE, lang: 'id', audio: { playSfx }, ontap },
  });
  return { root, ontap, playSfx };
};

const card = (root: HTMLElement): HTMLButtonElement => {
  const found = root.querySelector('button');
  if (found === null) throw new Error('no phrase card button');
  return found;
};

const tap = (root: HTMLElement): void => {
  card(root).click();
  flushSync();
};

const shown = (root: HTMLElement): string =>
  root.querySelector('[aria-live="polite"]')?.textContent.trim() ?? '';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the first screen', () => {
  it('shows one button, the phrase card, named by the phrase in its language', () => {
    const { root } = view();
    expect(root.querySelectorAll('button')).toHaveLength(1);
    expect(card(root).textContent.trim()).toBe('selamat pagi');
    expect(card(root).lang).toBe('id');
  });

  it('shows no translation before a tap, in a polite live region', () => {
    const { root } = view();
    expect(root.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(shown(root)).toBe('');
  });

  it('sends the listen action and plays the phrase-tap sound on each tap', () => {
    const { root, ontap, playSfx } = view();
    tap(root);
    tap(root);
    expect(ontap).toHaveBeenCalledTimes(2);
    expect(playSfx.mock.calls).toEqual([['phrase-tap'], ['phrase-tap']]);
  });

  it('shows the translation after a tap', () => {
    const { root } = view();
    tap(root);
    expect(shown(root)).toBe('good morning');
  });

  it('hides the translation REVEAL_MS after the tap, not before', () => {
    const { root } = view();
    tap(root);
    vi.advanceTimersByTime(REVEAL_MS - 1);
    flushSync();
    expect(shown(root)).toBe('good morning');
    vi.advanceTimersByTime(1);
    flushSync();
    expect(shown(root)).toBe('');
  });

  it('restarts the reveal at each tap', () => {
    const { root } = view();
    tap(root);
    vi.advanceTimersByTime(REVEAL_MS - 1);
    tap(root);
    vi.advanceTimersByTime(REVEAL_MS - 1);
    flushSync();
    expect(shown(root)).toBe('good morning');
  });

  it('leaves no timer running once unmounted', () => {
    const { root } = view();
    tap(root);
    if (mounted !== undefined) void unmount(mounted);
    mounted = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });
});
