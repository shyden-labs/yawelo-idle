import { describe, expect, it } from 'vitest';
import { parts, t } from '../src/i18n/catalogue';

/**
 * Before the Settings dialog's code loads, its strings are not in the
 * catalogue (#144): asking for one names the key, never shows a blank.
 * This file imports no Settings module, so the strings stay unloaded.
 */
describe('a Settings string before the dialog loads', () => {
  it('t names the key and the language', () => {
    expect(() => t('id', 'settings.title')).toThrow(
      't: settings.title (id) is not loaded yet',
    );
  });

  it('parts names the key and the language', () => {
    expect(() => parts('en', 'settings.close')).toThrow(
      't: settings.close (en) is not loaded yet',
    );
  });
});
