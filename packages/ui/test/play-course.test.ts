import { describe, expect, it } from 'vitest';
import type { CoursePack } from '@yawelo-idle/content';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import idEn from '../../content/courses/id-en.json' with { type: 'json' };
import {
  FIRST_PHRASE,
  firstPhrase,
  playCourse,
  readPack,
} from '../src/play-course';
import type { CourseId } from '../src/start';

const PACKS: Readonly<Record<CourseId, unknown>> = {
  'en-id': enId,
  'id-en': idEn,
};

describe('readPack', () => {
  it.each(['en-id', 'id-en'] as const)('reads the %s pack', (course) => {
    expect(readPack(PACKS[course]).id).toBe(course);
  });

  it('refuses a pack the loader refuses, naming the field', () => {
    expect(() => readPack({ ...enId, targetLang: 'en' })).toThrow(
      'course course: targetLang is the same as sourceLang (en)',
    );
  });
});

describe('playCourse', () => {
  it.each(['en-id', 'id-en'] as const)(
    'plays the %s pack with every Encounter priced',
    (course) => {
      const played = playCourse(readPack(PACKS[course]));
      const encounters = played.regions.flatMap((region) => region.encounters);
      expect(played.id).toBe(course);
      expect(encounters.length).toBeGreaterThan(0);
      expect(encounters.every(({ c0, p0 }) => c0 > 0 && p0 > 0)).toBe(true);
    },
  );
});

describe('firstPhrase', () => {
  it('is selamat pagi, meaning good morning, in en-id', () => {
    expect(firstPhrase(readPack(enId), 'en-id')).toEqual({
      id: 'selamat-pagi',
      target: 'selamat pagi',
      translation: 'good morning',
    });
  });

  it('is good morning, meaning selamat pagi, in id-en', () => {
    expect(firstPhrase(readPack(idEn), 'id-en')).toEqual({
      id: 'good-morning',
      target: 'good morning',
      translation: 'selamat pagi',
    });
  });

  it('refuses a pack without the first phrase, naming it', () => {
    const pack = readPack(enId);
    const without: CoursePack = {
      ...pack,
      lexicon: pack.lexicon.filter(({ id }) => id !== FIRST_PHRASE['en-id']),
    };
    expect(() => firstPhrase(without, 'en-id')).toThrow(
      'the en-id pack has no first phrase selamat-pagi',
    );
  });
});
