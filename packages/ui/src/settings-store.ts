import type { PlatformStorage } from '@yawelo-idle/platform';
import type { Notation } from './format-num';

/**
 * The player's display settings on this device (#129 AC3; spec §6.3), kept
 * in `platform.storage` under SETTINGS_KEY, beside the save's `save/` copies.
 * The settings screen (#144) adds its rows here.
 */
export const SETTINGS_KEY = 'settings';

/** Notation before the player picks one: readable suffixes (research H10). */
export const DEFAULT_NOTATION: Notation = 'short';

export interface SettingsStore {
  /** Svelte's store contract: `run` gets the notation now and on every change. */
  subscribe(run: (notation: Notation) => void): () => void;
  /** Reads the stored settings; anything unreadable leaves the defaults. */
  load(): Promise<void>;
  /** Applies `notation` at once, then stores it. */
  setNotation(notation: Notation): Promise<void>;
}

export function createSettingsStore(_storage: PlatformStorage): SettingsStore {
  throw new Error('createSettingsStore: not built yet (#129)');
}
