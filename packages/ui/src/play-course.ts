/**
 * The course a player's choice plays (#130): a content pack, checked by the
 * loader, joined into the nested shape core reads and priced from BALANCE.
 */
import { resolveCourse, type Course } from '@yawelo-idle/core';
import {
  loadCourse,
  projectCourse,
  type CoursePack,
} from '@yawelo-idle/content';
import type { CourseId } from './start';

/** The phrase a new player first sees and taps (spec §4.1 step 1). */
export interface FirstPhrase {
  readonly id: string;
  /** The phrase in the language being learned. */
  readonly target: string;
  /** Its meaning in the language the course is taught in. */
  readonly translation: string;
}

/**
 * The lexicon id of each course's first phrase. Nothing in a pack marks a
 * phrase as first; the `first-phrase` story line names this one.
 */
export const FIRST_PHRASE: Readonly<Record<CourseId, string>> = {
  'en-id': 'selamat-pagi',
  'id-en': 'good-morning',
};

/** The pack `json` holds, checked; refuses one the loader refuses, naming each error. */
export function readPack(json: unknown): CoursePack {
  const loaded = loadCourse(json);
  if (loaded.ok) return loaded.course;
  throw new Error(loaded.errors.map(({ message }) => message).join('\n'));
}

/** The course core plays from `pack`. */
export function playCourse(pack: CoursePack): Course {
  return resolveCourse(projectCourse(pack));
}

/** The first phrase of `course` in `pack`; refuses a pack without it, by name. */
export function firstPhrase(pack: CoursePack, course: CourseId): FirstPhrase {
  const id = FIRST_PHRASE[course];
  const entry = pack.lexicon.find((each) => each.id === id);
  if (entry === undefined)
    throw new Error(`the ${course} pack has no first phrase ${id}`);
  // The schema requires at least one translation; the first is the main one.
  const [translation = ''] = entry.translations;
  return { id, target: entry.target, translation };
}
