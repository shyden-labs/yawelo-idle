import { describe, expect, it } from 'vitest';
import { en, id, t } from '../src/i18n/catalogue';
import { settingsEn, settingsId } from '../src/i18n/settings-strings';

/**
 * The first paint loads only the strings it shows (#144, #123 AC4's budget):
 * the Settings dialog is fetched on first open (`loadSettings`), so the words
 * only it shows travel with it, in their own catalogue, and are added to `t`
 * when it loads.
 */
const dialogOnly = [
  'settings.breakReminder',
  'settings.breakReminderHelp',
  'settings.close',
  'settings.motion',
  'settings.motionHelp',
  'settings.notation',
  'settings.notationHelp',
  'settings.readableFont',
  'settings.readableFontHelp',
  'settings.textSize',
  'settings.textSizeHelp',
  'settings.title',
];

describe('the Settings dialog’s own catalogue', () => {
  it('holds exactly the words only the dialog shows', () => {
    expect(Object.keys(settingsEn).sort()).toEqual(dialogOnly);
    expect(Object.keys(settingsId).sort()).toEqual(dialogOnly);
  });

  it.each(dialogOnly)('%s is not in the first-paint catalogue', (key) => {
    expect(Object.keys(en)).not.toContain(key);
    expect(Object.keys(id)).not.toContain(key);
  });

  it('is what t reads once the dialog’s strings have loaded', () => {
    expect(t('en', 'settings.title')).toBe(settingsEn['settings.title']);
    expect(t('id', 'settings.title')).toBe(settingsId['settings.title']);
  });
});
