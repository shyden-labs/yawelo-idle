import type { PlatformStorage } from '@yawelo-idle/platform';
import { describe, expect, it } from 'vitest';
import type { StartChoice } from '../src/start';
import { CHOICE_KEY, keepChoice, readChoice } from '../src/start-choice';

/**
 * The first-launch choice persists through `platform.storage` (#127 AC1), so
 * only the first launch asks. The storage is a Map standing in for the
 * platform's.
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

const CHOICES: readonly StartChoice[] = [
  { course: 'en-id', locale: 'en' },
  { course: 'en-id', locale: 'id' },
  { course: 'id-en', locale: 'en' },
  { course: 'id-en', locale: 'id' },
];

describe('the first-launch choice (#127 AC1)', () => {
  it('reads as none when nothing is stored', async () => {
    expect(await readChoice(memoryStorage())).toBeUndefined();
  });

  it.each(CHOICES)('reads a stored %o', async (choice) => {
    const storage = memoryStorage({ [CHOICE_KEY]: JSON.stringify(choice) });
    expect(await readChoice(storage)).toEqual(choice);
  });

  it('reads only the course and language from what is stored', async () => {
    const storage = memoryStorage({
      [CHOICE_KEY]: '{"course":"id-en","locale":"id","extra":1}',
    });
    expect(await readChoice(storage)).toEqual({
      course: 'id-en',
      locale: 'id',
    });
  });

  it.each([
    ['bytes that are not JSON', '{not json'],
    ['JSON that is not an object', '"en-id"'],
    ['null', 'null'],
    ['a course it does not know', '{"course":"fr-en","locale":"en"}'],
    ['a language it does not know', '{"course":"en-id","locale":"fr"}'],
    ['no course', '{"locale":"en"}'],
    ['no language', '{"course":"en-id"}'],
  ])('reads as none for %s', async (_name, text) => {
    const storage = memoryStorage({ [CHOICE_KEY]: text });
    expect(await readChoice(storage)).toBeUndefined();
  });

  it.each(CHOICES)('keeps %o, so a later launch reads it', async (choice) => {
    const storage = memoryStorage();
    await keepChoice(storage, choice);
    expect(await storage.keys()).toEqual([CHOICE_KEY]);
    expect(await readChoice(storage)).toEqual(choice);
  });

  it.each([
    ['a course it does not know', { course: 'fr-en', locale: 'en' }],
    ['a language it does not know', { course: 'en-id', locale: 'fr' }],
  ])('refuses %s, storing nothing', async (_name, choice) => {
    const storage = memoryStorage();
    await expect(
      keepChoice(storage, choice as unknown as StartChoice),
    ).rejects.toThrow(RangeError);
    expect(await storage.keys()).toEqual([]);
  });
});
