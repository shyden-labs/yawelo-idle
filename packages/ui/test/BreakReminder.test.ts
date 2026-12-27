// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import BreakReminder from '../src/BreakReminder.svelte';
import type { UiLocale } from '../src/i18n/catalogue';

/**
 * The break reminder (#1415 AC3; Komdigi AD01): after an hour in front the
 * player is told, without blame, that a break might feel good, and one
 * button carries on. Copy approved by Shyden on 2026-12-27; Indonesian read
 * back by Google (docs/translations/2026-12-27-break-reminder-id.md).
 */
let mounted: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

function view(locale: UiLocale) {
  const ondismiss = vi.fn<() => void>();
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(BreakReminder, { target, props: { locale, ondismiss } });
  flushSync();
  return { root: target, ondismiss };
}

/** The text of the element that labels `dialog`, or undefined. */
const label = (dialog: Element | null): string | undefined => {
  const id = dialog?.getAttribute('aria-labelledby');
  if (id === null || id === undefined) return undefined;
  return document.getElementById(id)?.textContent ?? undefined;
};

describe('the break reminder', () => {
  it.each([
    [
      'en',
      "You've been playing for an hour. A short break might feel good.",
      'Keep playing',
    ],
    [
      'id',
      'Anda sudah bermain selama satu jam. Istirahat sebentar mungkin terasa menyenangkan.',
      'Lanjutkan bermain',
    ],
  ] as const)(
    'in %s, says so and offers one button',
    (locale, message, button) => {
      const { root } = view(locale);
      const dialog = root.querySelector('[role="alertdialog"]');
      const buttons = [...root.querySelectorAll('button')];
      expect({
        message: label(dialog),
        lang: dialog?.getAttribute('lang'),
        buttons: buttons.map((each) => each.textContent.trim()),
      }).toEqual({ message, lang: locale, buttons: [button] });
    },
  );

  it('puts the keyboard on its button when it appears', () => {
    const { root } = view('en');
    expect(document.activeElement).toBe(root.querySelector('button'));
  });

  it('is dismissed once by its button', () => {
    const { root, ondismiss } = view('en');
    root.querySelector('button')?.click();
    flushSync();
    expect(ondismiss).toHaveBeenCalledTimes(1);
  });
});
