import type { PlatformStorage } from '@yawelo-idle/platform';
import { describe, expect, it } from 'vitest';
import type { Notation } from '../src/format-num';
import {
  createSettingsStore,
  DEFAULT_NOTATION,
  SETTINGS_KEY,
} from '../src/settings-store';

/**
 * The notation setting persists through `platform.storage` and applies at
 * once (#129 AC3). The storage is a Map standing in for the platform's.
 */
function memoryStorage(initial: Record<string, string> = {}): PlatformStorage {
  const held = new Map<string, Uint8Array>(
    Object.entries(initial).map(([key, text]) => [
      key,
      new TextEncoder().encode(text),
    ]),
  );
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
    keys: () => Promise.resolve([...held.keys()].sort()),
  };
}

function current(store: {
  subscribe(run: (n: Notation) => void): () => void;
}): Notation {
  let seen: Notation | undefined;
  store.subscribe((n) => (seen = n))();
  if (seen === undefined) throw new Error('subscribe did not call run at once');
  return seen;
}

describe('the settings store (AC3)', () => {
  it('starts on the default notation, short', () => {
    expect(DEFAULT_NOTATION).toBe('short');
    expect(current(createSettingsStore(memoryStorage()))).toBe('short');
  });

  it('keeps the default when nothing is stored', async () => {
    const store = createSettingsStore(memoryStorage());
    await store.load();
    expect(current(store)).toBe('short');
  });

  it.each(['words', 'short', 'scientific'] as const)(
    'loads a stored %s',
    async (notation) => {
      const store = createSettingsStore(
        memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ notation }) }),
      );
      await store.load();
      expect(current(store)).toBe(notation);
    },
  );

  it.each([
    ['bytes that are not JSON', '{not json'],
    ['a notation it does not know', '{"notation":"engineering"}'],
    ['a notation that is not a string', '{"notation":3}'],
    ['JSON that is not an object', '"words"'],
    ['null', 'null'],
  ])('keeps the default for %s', async (_name, text) => {
    const store = createSettingsStore(memoryStorage({ [SETTINGS_KEY]: text }));
    await store.load();
    expect(current(store)).toBe('short');
  });

  it('applies a new notation to subscribers before it is stored', () => {
    const store = createSettingsStore(memoryStorage());
    const seen: Notation[] = [];
    const stop = store.subscribe((n) => seen.push(n));
    void store.setNotation('words');
    expect(seen).toEqual(['short', 'words']);
    stop();
  });

  it('stops calling a subscriber once it unsubscribes', async () => {
    const store = createSettingsStore(memoryStorage());
    const seen: Notation[] = [];
    store.subscribe((n) => seen.push(n))();
    await store.setNotation('scientific');
    expect(seen).toEqual(['short']);
  });

  it('stores the notation, so a fresh store loads it', async () => {
    const storage = memoryStorage();
    await createSettingsStore(storage).setNotation('scientific');
    const fresh = createSettingsStore(storage);
    await fresh.load();
    expect(current(fresh)).toBe('scientific');
  });

  it('refuses a notation it does not know, changing nothing', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await expect(store.setNotation('engineering' as Notation)).rejects.toThrow(
      RangeError,
    );
    expect(current(store)).toBe('short');
    expect(await storage.keys()).toEqual([]);
  });
});

function reminderOn(store: {
  subscribeBreakReminder(run: (on: boolean) => void): () => void;
}): boolean {
  let seen: boolean | undefined;
  store.subscribeBreakReminder((on) => (seen = on))();
  if (seen === undefined) throw new Error('subscribe did not call run at once');
  return seen;
}

/**
 * The break reminder is on for every player and can be switched off in
 * Settings (#1415 AC4; Shyden 2026-12-27, #1327 answer (a)).
 */
describe('the break reminder setting (#1415 AC4)', () => {
  it('starts on, for every player', () => {
    expect(reminderOn(createSettingsStore(memoryStorage()))).toBe(true);
  });

  it('stores a switched-off reminder, so a fresh store loads it off', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await store.setBreakReminder(false);
    const fresh = createSettingsStore(storage);
    await fresh.load();
    expect({ now: reminderOn(store), fresh: reminderOn(fresh) }).toEqual({
      now: false,
      fresh: false,
    });
  });

  it('keeps the reminder off when the notation changes, and the notation when the reminder does', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await store.setNotation('words');
    await store.setBreakReminder(false);
    await store.setNotation('scientific');
    const fresh = createSettingsStore(storage);
    await fresh.load();
    expect({ notation: current(fresh), on: reminderOn(fresh) }).toEqual({
      notation: 'scientific',
      on: false,
    });
  });

  it.each([
    ['a string', '{"breakReminder":"no"}'],
    ['a number', '{"breakReminder":0}'],
    ['null', '{"breakReminder":null}'],
    ['nothing', '{"notation":"words"}'],
  ])('leaves the reminder on when the stored value is %s', async (_, text) => {
    const store = createSettingsStore(memoryStorage({ [SETTINGS_KEY]: text }));
    await store.load();
    expect(reminderOn(store)).toBe(true);
  });

  it('refuses a value that is not true or false, changing nothing', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await expect(
      store.setBreakReminder('off' as unknown as boolean),
    ).rejects.toThrow(RangeError);
    expect({ on: reminderOn(store), keys: await storage.keys() }).toEqual({
      on: true,
      keys: [],
    });
  });
});
