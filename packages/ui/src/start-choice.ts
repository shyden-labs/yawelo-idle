import type { PlatformStorage } from '@yawelo-idle/platform';
import type { StartChoice } from './start';

/**
 * The player's first-launch choice, kept in `platform.storage` under
 * CHOICE_KEY (#127 AC1): a later launch opens in the course and language
 * chosen, rather than asking again.
 */
export const CHOICE_KEY = 'start-choice';

/** The stored choice, or undefined when none is stored or it is unreadable. */
export function readChoice(
  _storage: PlatformStorage,
): Promise<StartChoice | undefined> {
  throw new Error('readChoice: not written yet');
}

/** Stores `choice`; refuses a course or language it does not know. */
export function keepChoice(
  _storage: PlatformStorage,
  _choice: StartChoice,
): Promise<void> {
  throw new Error('keepChoice: not written yet');
}
