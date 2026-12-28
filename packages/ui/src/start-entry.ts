/**
 * The first-launch screen's entry, `@yawelo-idle/ui/start` (#127): its own,
 * like the game store's, so the coming-soon page at /play/ never loads it
 * (#123 AC4's first-paint budget; measured on #1336: 21,297 bytes gzipped
 * against 20,000 when the shell's entry re-exported it).
 */
export { default as Game } from './Game.svelte';
export { default as StartScreen } from './StartScreen.svelte';
export { createSettingsStore } from './settings-store';
export { COURSES, type CourseId, type StartChoice } from './start';
export type { UiLocale } from './i18n/catalogue';
export { CHOICE_KEY, keepChoice, readChoice } from './start-choice';
