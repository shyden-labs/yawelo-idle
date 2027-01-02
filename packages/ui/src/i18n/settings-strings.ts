/**
 * The strings only the Settings dialog shows (#144), loaded with the dialog's
 * own code (`loadSettings`), so the first paint does not carry them (#123
 * AC4's budget). Importing this module adds them to `t` and `parts`.
 */
import settingsEnStrings from './settings-en.json' with { type: 'json' };
import settingsIdStrings from './settings-id.json' with { type: 'json' };
import { addSettingsStrings, type SettingsKey } from './catalogue';

/** The dialog's English strings, the source. */
export const settingsEn: Record<SettingsKey, string> = settingsEnStrings;

/** The dialog's Indonesian strings, one for every English key. */
export const settingsId: Record<SettingsKey, string> = settingsIdStrings;

addSettingsStrings({ en: settingsEn, id: settingsId });
