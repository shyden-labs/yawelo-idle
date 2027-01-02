import type { PlatformStorage } from '@yawelo-idle/platform';
import { NOTATIONS, type Notation } from './format-num';

/**
 * The player's settings on this device (#129 AC3; spec §6.3), kept in
 * `platform.storage` under SETTINGS_KEY, beside the save's `save/` copies:
 * the number notation and whether the break reminder shows (#1415 AC4).
 * The settings screen (#144) adds its rows here.
 */
export const SETTINGS_KEY = 'settings';

/** Notation before the player picks one: readable suffixes (research H10). */
export const DEFAULT_NOTATION: Notation = 'short';

/**
 * The break reminder is on for every player until switched off in Settings
 * (#1415 AC4; Shyden 2026-12-27, #1327 answer (a)).
 */
export const DEFAULT_BREAK_REMINDER = true;

/**
 * How much the game animates (#144 AC2): `system` follows the device's
 * `prefers-reduced-motion`, `reduce` stops non-essential animation whatever
 * the device says, and `full` keeps it whatever the device says.
 */
export const MOTIONS = ['system', 'reduce', 'full'] as const;
export type Motion = (typeof MOTIONS)[number];

/** Before the player picks, the device's own preference is honoured (AC2). */
export const DEFAULT_MOTION: Motion = 'system';

/**
 * Text sizes the player can pick (#144 AC1), in percent of the game's own
 * size: up to 200%, as WCAG 1.4.4 Resize Text asks.
 */
export const TEXT_SIZES = [100, 125, 150, 175, 200] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** Before the player picks, text shows at the game's own size. */
export const DEFAULT_TEXT_SIZE: TextSize = 100;

/** The easier-to-read font (#144 AC3) is off until switched on in Settings. */
export const DEFAULT_READABLE_FONT = false;

export interface SettingsStore {
  /** Svelte's store contract: `run` gets the notation now and on every change. */
  subscribe(run: (notation: Notation) => void): () => void;
  /** Reads the stored settings; anything unreadable leaves the defaults. */
  load(): Promise<void>;
  /** Applies `notation` at once, then stores it. */
  setNotation(notation: Notation): Promise<void>;
  /** `run` gets whether the break reminder is on, now and on every change. */
  subscribeBreakReminder(run: (on: boolean) => void): () => void;
  /** Switches the break reminder on or off at once, then stores it. */
  setBreakReminder(on: boolean): Promise<void>;
  /** `run` gets the motion setting, now and on every change. */
  subscribeMotion(run: (motion: Motion) => void): () => void;
  /** Applies `motion` at once, then stores it. */
  setMotion(motion: Motion): Promise<void>;
  /** `run` gets the text size, now and on every change. */
  subscribeTextSize(run: (size: TextSize) => void): () => void;
  /** Applies `size` at once, then stores it. */
  setTextSize(size: TextSize): Promise<void>;
  /** `run` gets whether the easier-to-read font is on, now and on every change. */
  subscribeReadableFont(run: (on: boolean) => void): () => void;
  /** Switches the easier-to-read font on or off at once, then stores it. */
  setReadableFont(on: boolean): Promise<void>;
}

function isMotion(value: unknown): value is Motion {
  return (MOTIONS as readonly unknown[]).includes(value);
}

function isNotation(value: unknown): value is Notation {
  return (NOTATIONS as readonly unknown[]).includes(value);
}

interface Stored {
  readonly notation?: unknown;
  readonly breakReminder?: unknown;
  readonly motion?: unknown;
}

/** The stored settings, each field as found; unreadable bytes give none. */
function stored(bytes: Uint8Array): Stored {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return {};
  }
  return typeof parsed === 'object' && parsed !== null ? parsed : {};
}

export function createSettingsStore(storage: PlatformStorage): SettingsStore {
  let notation: Notation = DEFAULT_NOTATION;
  let breakReminder = DEFAULT_BREAK_REMINDER;
  const runs = new Set<(notation: Notation) => void>();
  const reminderRuns = new Set<(on: boolean) => void>();
  let motion: Motion = DEFAULT_MOTION;
  const motionRuns = new Set<(motion: Motion) => void>();

  function applyMotion(next: Motion): void {
    motion = next;
    for (const run of motionRuns) run(motion);
  }

  function apply(next: Notation): void {
    notation = next;
    for (const run of runs) run(notation);
  }

  function applyReminder(next: boolean): void {
    breakReminder = next;
    for (const run of reminderRuns) run(breakReminder);
  }

  /** Writes every setting, so changing one never drops another. */
  function save(): Promise<void> {
    return storage.set(
      SETTINGS_KEY,
      new TextEncoder().encode(
        JSON.stringify({ notation, breakReminder, motion }),
      ),
    );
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
      const found = bytes === undefined ? {} : stored(bytes);
      if (isNotation(found.notation)) apply(found.notation);
      if (typeof found.breakReminder === 'boolean')
        applyReminder(found.breakReminder);
      if (isMotion(found.motion)) applyMotion(found.motion);
    },

    subscribeBreakReminder(run) {
      reminderRuns.add(run);
      run(breakReminder);
      return () => {
        reminderRuns.delete(run);
      };
    },

    async setBreakReminder(on) {
      if (typeof on !== 'boolean') {
        throw new RangeError(
          `setBreakReminder: not true or false: ${String(on)}`,
        );
      }
      applyReminder(on);
      await save();
    },

    subscribeMotion(run) {
      motionRuns.add(run);
      run(motion);
      return () => {
        motionRuns.delete(run);
      };
    },

    async setMotion(next) {
      if (!isMotion(next)) {
        throw new RangeError(`setMotion: unknown motion ${String(next)}`);
      }
      applyMotion(next);
      await save();
    },

    subscribeTextSize() {
      throw new Error('not built yet (#144)');
    },

    setTextSize() {
      throw new Error('not built yet (#144)');
    },

    subscribeReadableFont() {
      throw new Error('not built yet (#144)');
    },

    setReadableFont() {
      throw new Error('not built yet (#144)');
    },

    async setNotation(next) {
      if (!isNotation(next)) {
        throw new RangeError(`setNotation: unknown notation ${String(next)}`);
      }
      apply(next);
      await save();
    },
  };
}
