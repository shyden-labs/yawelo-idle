// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import StartScreen from '../src/StartScreen.svelte';
import type { StartChoice } from '../src/start';
import type { UiLocale } from '../src/i18n/catalogue';

/**
 * The first-launch screen (#127 AC1): the player picks a course and the
 * game's language. The language follows the chosen course's source language
 * until the player picks one, and the screen speaks the language picked.
 */
let mounted: ReturnType<typeof mount> | undefined;

function view(locale: UiLocale) {
  const onstart = vi.fn<(choice: StartChoice) => void>();
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(StartScreen, { target, props: { locale, onstart } });
  return { root: target, onstart };
}

/** The screen with a listener for the language it speaks (AC3). */
function heard(locale: UiLocale) {
  const onlocale = vi.fn<(spoken: UiLocale) => void>();
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(StartScreen, {
    target,
    props: { locale, onstart: vi.fn(), onlocale },
  });
  flushSync();
  return { root: target, onlocale };
}

const radio = (root: HTMLElement, name: string, value: string) => {
  const input = root.querySelector<HTMLInputElement>(
    `input[name="${name}"][value="${value}"]`,
  );
  if (input === null) throw new Error(`no ${name} choice "${value}"`);
  return input;
};

const pick = (root: HTMLElement, name: string, value: string): void => {
  radio(root, name, value).click();
  flushSync();
};

const start = (root: HTMLElement): void => {
  root.querySelector<HTMLButtonElement>('button')?.click();
  flushSync();
};

const legends = (root: HTMLElement) =>
  [...root.querySelectorAll('legend')].map((legend) => legend.textContent);

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

describe('the first-launch screen (#127 AC1)', () => {
  it.each([
    ['en', ['What do you want to learn?', 'Game language'], 'Start playing'],
    [
      'id',
      ['Apa yang ingin Anda pelajari?', 'Bahasa permainan'],
      'Mulai bermain',
    ],
  ] as const)('speaks %s when opened in it', (locale, legend, button) => {
    const { root } = view(locale);
    expect(legends(root)).toEqual(legend);
    expect(root.querySelector('button')?.textContent).toBe(button);
    expect(root.querySelector('main')?.getAttribute('lang')).toBe(locale);
    expect(root.querySelector('main > h1')?.textContent).toBe('Yawelo Idle');
  });

  it('offers both courses and both languages, each language in its own words', () => {
    const { root } = view('en');
    expect(radio(root, 'course', 'en-id').labels?.[0]?.textContent.trim()).toBe(
      'Learn Indonesian',
    );
    expect(radio(root, 'course', 'id-en').labels?.[0]?.textContent.trim()).toBe(
      'Learn English',
    );
    expect(radio(root, 'locale', 'en').labels?.[0]?.textContent.trim()).toBe(
      'English',
    );
    expect(radio(root, 'locale', 'id').labels?.[0]?.textContent.trim()).toBe(
      'Bahasa Indonesia',
    );
    expect(radio(root, 'locale', 'id').labels?.[0]?.getAttribute('lang')).toBe(
      'id',
    );
  });

  it('cannot start before a course is picked', () => {
    const { root, onstart } = view('en');
    expect(root.querySelector('button')?.disabled).toBe(true);
    start(root);
    expect(onstart).not.toHaveBeenCalled();
  });

  it.each([
    ['en', 'id-en', 'id', 'Mulai bermain'],
    ['id', 'en-id', 'en', 'Start playing'],
    ['en', 'en-id', 'en', 'Start playing'],
  ] as const)(
    'opened in %s, picking %s turns the language to its source, %s',
    (locale, course, source, button) => {
      const { root, onstart } = view(locale);
      pick(root, 'course', course);
      expect(radio(root, 'locale', source).checked).toBe(true);
      expect(root.querySelector('button')?.textContent).toBe(button);
      start(root);
      expect(onstart).toHaveBeenCalledWith({ course, locale: source });
    },
  );

  it('keeps the language the player picked when the course changes', () => {
    const { root, onstart } = view('en');
    pick(root, 'locale', 'id');
    pick(root, 'course', 'en-id');
    expect(radio(root, 'locale', 'id').checked).toBe(true);
    expect(root.querySelector('main')?.getAttribute('lang')).toBe('id');
    start(root);
    expect(onstart).toHaveBeenCalledWith({ course: 'en-id', locale: 'id' });
  });

  it('starts once however often the button is pressed', () => {
    const { root, onstart } = view('en');
    pick(root, 'course', 'en-id');
    start(root);
    start(root);
    expect(onstart).toHaveBeenCalledTimes(1);
  });
});

describe('the language the first-launch screen speaks (#127 AC3)', () => {
  it('is reported when the screen opens, and at each change, once each', () => {
    const { root, onlocale } = heard('en');
    expect(onlocale.mock.calls).toEqual([['en']]);
    pick(root, 'course', 'id-en');
    expect(onlocale.mock.calls).toEqual([['en'], ['id']]);
    pick(root, 'locale', 'en');
    expect(onlocale.mock.calls).toEqual([['en'], ['id'], ['en']]);
  });

  it('is not reported again when a choice leaves it the same', () => {
    const { root, onlocale } = heard('id');
    pick(root, 'course', 'id-en');
    expect(onlocale.mock.calls).toEqual([['id']]);
  });
});
