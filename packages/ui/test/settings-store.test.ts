import type { PlatformStorage } from '@yawelo-idle/platform';
import { describe, expect, it } from 'vitest';
import type { Notation } from '../src/format-num';
import {
  createSettingsStore,
  DEFAULT_MOTION,
  DEFAULT_NOTATION,
  MOTIONS,
  type Motion,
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

function motionNow(store: {
  subscribeMotion(run: (m: Motion) => void): () => void;
}): Motion {
  let seen: Motion | undefined;
  store.subscribeMotion((m) => (seen = m))();
  if (seen === undefined)
    throw new Error('subscribeMotion did not call run at once');
  return seen;
}

describe('the reduced motion override (#144 AC2)', () => {
  it('starts on system, honouring the device by default', () => {
    expect({
      constant: DEFAULT_MOTION,
      store: motionNow(createSettingsStore(memoryStorage())),
    }).toEqual({ constant: 'system', store: 'system' });
  });

  it('offers exactly system, reduce and full', () => {
    expect(MOTIONS).toEqual(['system', 'reduce', 'full']);
  });

  it.each(['system', 'reduce', 'full'] as const)(
    'stores %s, so a fresh store loads it',
    async (motion) => {
      const storage = memoryStorage();
      const store = createSettingsStore(storage);
      await store.setMotion(motion);
      const fresh = createSettingsStore(storage);
      await fresh.load();
      expect({ now: motionNow(store), fresh: motionNow(fresh) }).toEqual({
        now: motion,
        fresh: motion,
      });
    },
  );

  it('applies a new motion setting to subscribers before it is stored', () => {
    const store = createSettingsStore(memoryStorage());
    const seen: Motion[] = [];
    const stop = store.subscribeMotion((m) => seen.push(m));
    void store.setMotion('reduce');
    stop();
    expect(seen).toEqual(['system', 'reduce']);
  });

  it('stops calling a subscriber once it unsubscribes', async () => {
    const store = createSettingsStore(memoryStorage());
    const seen: Motion[] = [];
    store.subscribeMotion((m) => seen.push(m))();
    await store.setMotion('full');
    expect(seen).toEqual(['system']);
  });

  it('keeps every other setting when motion changes, and motion when they do', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await store.setMotion('reduce');
    await store.setNotation('words');
    await store.setBreakReminder(false);
    await store.setMotion('full');
    const fresh = createSettingsStore(storage);
    await fresh.load();
    expect({
      motion: motionNow(fresh),
      notation: current(fresh),
      on: reminderOn(fresh),
    }).toEqual({ motion: 'full', notation: 'words', on: false });
  });

  it.each([
    ['an unknown word', '{"motion":"slow"}'],
    ['a boolean', '{"motion":true}'],
    ['null', '{"motion":null}'],
    ['nothing', '{"notation":"words"}'],
  ])('stays on system when the stored value is %s', async (_, text) => {
    const store = createSettingsStore(memoryStorage({ [SETTINGS_KEY]: text }));
    await store.load();
    expect(motionNow(store)).toBe('system');
  });

  it('refuses a motion setting it does not know, changing nothing', async () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    await expect(store.setMotion('slow' as Motion)).rejects.toThrow(RangeError);
    expect({ motion: motionNow(store), keys: await storage.keys() }).toEqual({
      motion: 'system',
      keys: [],
    });
  });
});
