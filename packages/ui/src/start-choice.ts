import type { PlatformStorage } from '@yawelo-idle/platform';
import type { UiLocale } from './i18n/catalogue';
import { COURSES, type CourseId, type StartChoice } from './start';

/**
 * The player's first-launch choice, kept in `platform.storage` under
 * CHOICE_KEY (#127 AC1): a later launch opens in the course and language
 * chosen, rather than asking again.
 */
export const CHOICE_KEY = 'start-choice';

const LOCALES: readonly UiLocale[] = ['en', 'id'];

function isCourse(value: unknown): value is CourseId {
  return (COURSES as readonly unknown[]).includes(value);
}

function isLocale(value: unknown): value is UiLocale {
  return (LOCALES as readonly unknown[]).includes(value);
}

/** The stored choice, or undefined when none is stored or it is unreadable. */
export async function readChoice(
  storage: PlatformStorage,
): Promise<StartChoice | undefined> {
  const bytes = await storage.get(CHOICE_KEY);
  if (bytes === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
  const stored = parsed as { course?: unknown; locale?: unknown } | null;
  const course = stored?.course;
  const locale = stored?.locale;
  return isCourse(course) && isLocale(locale) ? { course, locale } : undefined;
}

/** Stores `choice`; refuses a course or language it does not know. */
export async function keepChoice(
  storage: PlatformStorage,
  choice: StartChoice,
): Promise<void> {
  if (!isCourse(choice.course) || !isLocale(choice.locale)) {
    throw new RangeError(
      `keepChoice: unknown course or language ${JSON.stringify(choice)}`,
    );
  }
  await storage.set(
    CHOICE_KEY,
    new TextEncoder().encode(JSON.stringify(choice)),
  );
}
