// @vitest-environment jsdom
import type { PlatformStorage } from '@yawelo-idle/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import SettingsDialog from '../src/SettingsDialog.svelte';
import type { UiLocale } from '../src/i18n/catalogue';
import { createSettingsStore, type SettingsStore } from '../src/settings-store';

/**
 * The Settings dialog, slice 1 (#144 AC1, AC4, AC5, AC6): the two settings
 * the store holds, number notation and the break reminder, each with a
 * visible label and a description, applied at once through the store; Done
 * closes it. Copy approved by Shyden 2026-12-28; Indonesian read back on #144.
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

function view(
  locale: UiLocale = 'en',
  settings: SettingsStore = createSettingsStore(memoryStorage()),
) {
  const target = document.createElement('div');
  document.body.append(target);
  const onclose = vi.fn();
  const onlanguage = vi.fn<(next: UiLocale) => void>();
  mounted = mount(SettingsDialog, {
    target,
    props: { locale, settings, onclose, onlanguage },
  });
  flushSync();
  return { root: target, settings, onclose, onlanguage };
}

const radio = (root: HTMLElement, value: string) =>
  root.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`);
const reminder = (root: HTMLElement) =>
  root.querySelector<HTMLInputElement>(
    'input[type="checkbox"][aria-describedby="settings-break-help"]',
  );

/** The text of the element `id` names, or undefined. */
const textOf = (root: HTMLElement, id: string | null) =>
  id === null ? undefined : root.querySelector(`#${id}`)?.textContent.trim();

describe('the Settings dialog (#144 slice 1)', () => {
  it('is a dialog named by its title, speaking the player’s language', () => {
    const { root } = view();
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('lang')).toBe('en');
    expect(textOf(root, dialog?.getAttribute('aria-labelledby') ?? null)).toBe(
      'Settings',
    );
  });

  it.each([
    ['en', 'Big numbers', 'How large numbers are written.'],
    ['id', 'Angka besar', 'Cara penulisan angka yang besar.'],
  ] as const)(
    'labels the notation choice and describes it (%s, AC5)',
    (locale, label, help) => {
      const { root } = view(locale);
      const group = root.querySelector('fieldset');
      expect(group?.querySelector('legend')?.textContent.trim()).toBe(label);
      expect(
        textOf(root, group?.getAttribute('aria-describedby') ?? null),
      ).toBe(help);
    },
  );

  it.each([
    ['en', 'words', 'Words (1.2 million)'],
    ['en', 'short', 'Short (1.2M)'],
    ['en', 'scientific', 'Scientific (1.2e6)'],
    ['id', 'words', 'Kata (1,2 juta)'],
    ['id', 'short', 'Singkat (1,2 jt)'],
    ['id', 'scientific', 'Ilmiah (1,2e6)'],
  ] as const)('names the %s %s notation “%s”', (locale, value, label) => {
    const { root } = view(locale);
    expect(radio(root, value)?.closest('label')?.textContent.trim()).toBe(
      label,
    );
  });

  it('starts on the notation the store holds', () => {
    const { root } = view();
    expect(radio(root, 'short')?.checked).toBe(true);
    expect(radio(root, 'words')?.checked).toBe(false);
  });

  it('applies a picked notation at once, through the store (AC4)', () => {
    const { root, settings } = view();
    const seen: string[] = [];
    settings.subscribe((notation) => seen.push(notation));
    radio(root, 'words')?.click();
    flushSync();
    expect(seen.at(-1)).toBe('words');
    expect(radio(root, 'words')?.checked).toBe(true);
  });

  it.each([
    ['en', 'Break reminder', 'After an hour of play, suggest a short break.'],
    [
      'id',
      'Pengingat istirahat',
      'Setelah satu jam bermain, sarankan istirahat sebentar.',
    ],
  ] as const)(
    'labels the break reminder switch and describes it (%s, AC5, AC6)',
    (locale, label, help) => {
      const { root } = view(locale);
      const box = reminder(root);
      expect(box?.closest('label')?.textContent.trim()).toBe(label);
      expect(textOf(root, box?.getAttribute('aria-describedby') ?? null)).toBe(
        help,
      );
    },
  );

  it('shows the break reminder on by default (AC6)', () => {
    const { root } = view();
    expect(reminder(root)?.checked).toBe(true);
  });

  it('switches the break reminder off and on again through the store (AC6)', () => {
    const { root, settings } = view();
    const seen: boolean[] = [];
    settings.subscribeBreakReminder((on) => seen.push(on));
    reminder(root)?.click();
    flushSync();
    expect(seen.at(-1)).toBe(false);
    reminder(root)?.click();
    flushSync();
    expect(seen.at(-1)).toBe(true);
  });

  it.each([
    ['en', 'Done'],
    ['id', 'Selesai'],
  ] as const)('closes with its %s button “%s”', (locale, label) => {
    const { root, onclose } = view(locale);
    const done = [...root.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === label,
    );
    expect(done).toBeDefined();
    done?.click();
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape, as a dialog does', () => {
    const { root, onclose } = view();
    root
      .querySelector('[role="dialog"]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('stays open on any other key, so moving between settings never closes it', () => {
    const { root, onclose } = view();
    root
      .querySelector('[role="dialog"]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
    expect(onclose).not.toHaveBeenCalled();
  });

  it('starts the keyboard on the first setting (AC5)', () => {
    const { root } = view();
    expect(document.activeElement).toBe(radio(root, 'short'));
  });
});

/** The game-language radio for `id`, by its group's name. */
const languageRadio = (root: HTMLElement, id: UiLocale) =>
  root.querySelector<HTMLInputElement>(
    `input[type="radio"][name="settings-locale"][value="${id}"]`,
  );

describe('the game language in Settings (#127 AC1)', () => {
  it.each([
    ['en', 'Game language'],
    ['id', 'Bahasa permainan'],
  ] as const)(
    'is a group headed in the dialog’s language (%s: “%s”)',
    (locale, legend) => {
      const { root } = view(locale);
      const group = languageRadio(root, 'en')?.closest('fieldset');
      expect(group?.querySelector('legend')?.textContent.trim()).toBe(legend);
    },
  );

  it.each([
    ['en', 'English'],
    ['id', 'Bahasa Indonesia'],
  ] as const)(
    'names %s in its own language (“%s”), marked with that language',
    (id, name) => {
      const { root } = view('en');
      const label = languageRadio(root, id)?.closest('label');
      expect({
        text: label?.textContent.trim(),
        lang: label?.getAttribute('lang'),
      }).toEqual({ text: name, lang: id });
    },
  );

  it.each(['en', 'id'] as const)(
    'has the language the dialog speaks (%s) chosen',
    (locale) => {
      const { root } = view(locale);
      expect({
        en: languageRadio(root, 'en')?.checked,
        id: languageRadio(root, 'id')?.checked,
      }).toEqual({ en: locale === 'en', id: locale === 'id' });
    },
  );

  it('tells the game the language the player picks', () => {
    const { root, onlanguage } = view('en');
    languageRadio(root, 'id')?.click();
    flushSync();
    expect(onlanguage.mock.calls).toEqual([['id']]);
  });
});

describe('the Motion row in Settings (#144 AC2, AC4, AC5)', () => {
  /** The motion group: the fieldset whose radios are named `motion`. */
  const motionGroup = (root: HTMLElement) =>
    root.querySelector('input[name="motion"]')?.closest('fieldset');

  it.each([
    ['en', 'Motion', 'How much the game moves and animates.'],
    ['id', 'Gerakan', 'Seberapa banyak gerakan dan animasi dalam game.'],
  ] as const)(
    'labels the motion choice and describes it (%s, AC5)',
    (locale, label, help) => {
      const { root } = view(locale);
      const group = motionGroup(root);
      expect(group?.querySelector('legend')?.textContent.trim()).toBe(label);
      expect(
        textOf(root, group?.getAttribute('aria-describedby') ?? null),
      ).toBe(help);
    },
  );

  it.each([
    ['en', 'system', 'Same as this device'],
    ['en', 'reduce', 'Less motion'],
    ['en', 'full', 'Full motion'],
    ['id', 'system', 'Sama seperti perangkat ini'],
    ['id', 'reduce', 'Kurangi gerakan'],
    ['id', 'full', 'Gerakan penuh'],
  ] as const)('names the %s %s choice “%s” (AC5)', (locale, value, label) => {
    const { root } = view(locale);
    expect(
      root
        .querySelector(`input[name="motion"][value="${value}"]`)
        ?.closest('label')
        ?.textContent.trim(),
    ).toBe(label);
  });

  it('starts on the device’s own setting, the default (AC2)', () => {
    const { root } = view();
    expect(radio(root, 'system')?.checked).toBe(true);
    expect(radio(root, 'reduce')?.checked).toBe(false);
    expect(radio(root, 'full')?.checked).toBe(false);
  });

  it('starts on the motion the store holds', async () => {
    const settings = createSettingsStore(memoryStorage());
    await settings.setMotion('full');
    const { root } = view('en', settings);
    expect(radio(root, 'full')?.checked).toBe(true);
    expect(radio(root, 'system')?.checked).toBe(false);
  });

  it('applies a picked motion at once, through the store (AC4)', () => {
    const { root, settings } = view();
    const seen: string[] = [];
    settings.subscribeMotion((motion) => seen.push(motion));
    radio(root, 'reduce')?.click();
    flushSync();
    expect(seen.at(-1)).toBe('reduce');
    expect(radio(root, 'reduce')?.checked).toBe(true);
    expect(radio(root, 'system')?.checked).toBe(false);
  });
});

describe('the Text size row in Settings (#144 AC1, AC4, AC5)', () => {
  /** The text size group: the fieldset whose radios are named `textSize`. */
  const sizeGroup = (root: HTMLElement) =>
    root.querySelector('input[name="textSize"]')?.closest('fieldset');
  const size = (root: HTMLElement, value: number) =>
    root.querySelector<HTMLInputElement>(
      `input[name="textSize"][value="${String(value)}"]`,
    );

  it.each([
    ['en', 'Text size', 'Makes every word in the game bigger or smaller.'],
    [
      'id',
      'Ukuran teks',
      'Memperbesar atau memperkecil semua tulisan dalam game.',
    ],
  ] as const)(
    'labels the text size choice and describes it (%s, AC5)',
    (locale, label, help) => {
      const { root } = view(locale);
      const group = sizeGroup(root);
      expect(group?.querySelector('legend')?.textContent.trim()).toBe(label);
      expect(
        textOf(root, group?.getAttribute('aria-describedby') ?? null),
      ).toBe(help);
    },
  );

  it.each([
    ['en', 100],
    ['en', 125],
    ['en', 150],
    ['en', 175],
    ['en', 200],
    ['id', 100],
    ['id', 200],
  ] as const)(
    'names the %s %i choice as its percentage (AC1, WCAG 1.4.4)',
    (locale, value) => {
      const { root } = view(locale);
      expect(size(root, value)?.closest('label')?.textContent.trim()).toBe(
        `${String(value)}%`,
      );
    },
  );

  it('offers the five sizes, in order', () => {
    const { root } = view();
    expect(
      [
        ...root.querySelectorAll<HTMLInputElement>('input[name="textSize"]'),
      ].map((input) => input.value),
    ).toEqual(['100', '125', '150', '175', '200']);
  });

  it('starts on 100%, the default (AC1)', () => {
    const { root } = view();
    expect(size(root, 100)?.checked).toBe(true);
    expect(size(root, 150)?.checked).toBe(false);
  });

  it('starts on the size the store holds', async () => {
    const settings = createSettingsStore(memoryStorage());
    await settings.setTextSize(175);
    const { root } = view('en', settings);
    expect(size(root, 175)?.checked).toBe(true);
    expect(size(root, 100)?.checked).toBe(false);
  });

  it('applies a picked size at once, through the store (AC4)', () => {
    const { root, settings } = view();
    const seen: number[] = [];
    settings.subscribeTextSize((next) => seen.push(next));
    size(root, 150)?.click();
    flushSync();
    expect(seen.at(-1)).toBe(150);
    expect(size(root, 150)?.checked).toBe(true);
    expect(size(root, 100)?.checked).toBe(false);
  });
});

describe('the Easier-to-read font row in Settings (#144 AC3, AC4, AC5)', () => {
  const font = (root: HTMLElement) =>
    root.querySelector<HTMLInputElement>(
      'input[type="checkbox"][aria-describedby="settings-font-help"]',
    );

  it.each([
    [
      'en',
      'Easier-to-read font',
      'A clearer font with more space between letters, in every menu and card.',
    ],
    [
      'id',
      'Font yang lebih mudah dibaca',
      'Font yang lebih jelas dengan jarak antarhuruf yang lebih lebar, di semua menu dan kartu.',
    ],
  ] as const)(
    'labels the font switch and describes it (%s, AC5)',
    (locale, label, help) => {
      const { root } = view(locale);
      const input = font(root);
      expect(input?.closest('label')?.textContent.trim()).toBe(label);
      expect(
        textOf(root, input?.getAttribute('aria-describedby') ?? null),
      ).toBe(help);
    },
  );

  it('starts off, the default (AC3)', () => {
    const { root } = view();
    expect(font(root)?.checked).toBe(false);
  });

  it('starts on when the store holds it on', async () => {
    const settings = createSettingsStore(memoryStorage());
    await settings.setReadableFont(true);
    const { root } = view('en', settings);
    expect(font(root)?.checked).toBe(true);
  });

  it('switches the font on and off again through the store (AC4)', () => {
    const { root, settings } = view();
    const seen: boolean[] = [];
    settings.subscribeReadableFont((on) => seen.push(on));
    font(root)?.click();
    flushSync();
    const afterOn = { stored: seen.at(-1), shown: font(root)?.checked };
    font(root)?.click();
    flushSync();
    expect({
      afterOn,
      afterOff: { stored: seen.at(-1), shown: font(root)?.checked },
    }).toEqual({
      afterOn: { stored: true, shown: true },
      afterOff: { stored: false, shown: false },
    });
  });
});
