import type { Num } from '@yawelo-idle/core';
import type { UiLocale } from './i18n/catalogue';

/** How the player chose to see big numbers (#129; spec §6.3, DN9, H10). */
export type Notation = 'words' | 'short' | 'scientific';

export const NOTATIONS: readonly Notation[] = ['words', 'short', 'scientific'];

/** A number as shown, and as a screen reader should say it. */
export interface Formatted {
  readonly text: string;
  readonly label: string;
}

export function formatNum(
  _n: Num,
  _notation: Notation,
  _locale: UiLocale,
): Formatted {
  throw new Error('formatNum: not built yet (#129)');
}

export function parseScientific(_text: string, _locale: UiLocale): Num {
  throw new Error('parseScientific: not built yet (#129)');
}
