// @vitest-environment jsdom
import { Num } from '@yawelo-idle/core';
import { mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ShownNum from '../src/ShownNum.svelte';
import type { Notation } from '../src/format-num';
import type { UiLocale } from '../src/i18n/catalogue';

/**
 * A number on screen (#129 AC3): its text in the player's notation, and,
 * when that differs from the words form, the words form for screen readers
 * (visually hidden), with the shown text hidden from them.
 */
let mounted: ReturnType<typeof mount> | undefined;

const view = (
  value: Num,
  notation: Notation,
  locale: UiLocale,
): HTMLElement => {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(ShownNum, { target, props: { value, notation, locale } });
  return target;
};

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

describe('ShownNum (AC3)', () => {
  it.each([
    ['short', 'en', Num.from(1.234e6), '1.23M', '1.23 million'],
    ['scientific', 'en', Num.from(1.234e6), '1.23e6', '1.23 million'],
    ['short', 'id', Num.from(1.234e6), '1,23\u00a0jt', '1,23 juta'],
    [
      'words',
      'id',
      Num.fromTuple([1.5, 400]),
      '1,5e400',
      '1,5 kali sepuluh pangkat 400',
    ],
  ] as const)(
    'in %s, %s, shows %s and reads %s',
    (notation, locale, value, text, label) => {
      const root = view(value, notation, locale);
      expect(root.querySelector('[aria-hidden="true"]')?.textContent).toBe(
        text,
      );
      expect(root.querySelector('.visually-hidden')?.textContent).toBe(label);
      expect(root.textContent).toBe(text + label);
    },
  );

  it('shows one text, read as it is, when the words form is the same', () => {
    const root = view(Num.from(999), 'short', 'en');
    expect(root.textContent).toBe('999');
    expect(root.querySelector('[aria-hidden]')).toBeNull();
    expect(root.querySelector('.visually-hidden')).toBeNull();
  });
});
