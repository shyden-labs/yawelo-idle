import type { UiLocale } from './i18n/catalogue';

/**
 * The courses a player can take (spec D3): English speakers learning
 * Indonesian, and Indonesian speakers learning English. Each id names the
 * source language first.
 */
export const COURSES = ['en-id', 'id-en'] as const;
export type CourseId = (typeof COURSES)[number];

/** What the first-launch screen hands back (#127 AC1). */
export interface StartChoice {
  course: CourseId;
  locale: UiLocale;
}
