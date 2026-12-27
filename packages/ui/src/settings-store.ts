import type { PlatformStorage } from '@yawelo-idle/platform';
import { NOTATIONS, type Notation } from './format-num';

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
  /** Stub (#1415, red first): not yet written. */
  subscribeBreakReminder(run: (on: boolean) => void): () => void;
  /** Stub (#1415, red first): not yet written. */
  setBreakReminder(on: boolean): Promise<void>;
}

function isNotation(value: unknown): value is Notation {
  return (NOTATIONS as readonly unknown[]).includes(value);
}

/** The stored notation, or undefined when the bytes say none we know. */
function storedNotation(bytes: Uint8Array): Notation | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
  const notation = (parsed as { notation?: unknown } | null)?.notation;
  return isNotation(notation) ? notation : undefined;
}

export function createSettingsStore(storage: PlatformStorage): SettingsStore {
  let notation: Notation = DEFAULT_NOTATION;
  const runs = new Set<(notation: Notation) => void>();

  function apply(next: Notation): void {
    notation = next;
    for (const run of runs) run(notation);
  }

  return {
    subscribe(run) {
      runs.add(run);
      run(notation);
      return () => {
        runs.delete(run);
      };
    },

    async load() {
      const bytes = await storage.get(SETTINGS_KEY);
      const stored = bytes === undefined ? undefined : storedNotation(bytes);
      if (stored !== undefined) apply(stored);
    },

    subscribeBreakReminder() {
      return () => undefined;
    },

    setBreakReminder() {
      return Promise.resolve();
    },

    async setNotation(next) {
      if (!isNotation(next)) {
        throw new RangeError(`setNotation: unknown notation ${String(next)}`);
      }
      apply(next);
      await storage.set(
        SETTINGS_KEY,
        new TextEncoder().encode(JSON.stringify({ notation: next })),
      );
    },
  };
}
