import type { Licence } from '@yawelo-idle/content';
import type { UiKey } from './catalogue';

/**
 * Each UI string's source and licence (#102 AC3; spec §5.3, D17), judged by
 * the content licence guard. Every string so far was written for the game,
 * so it is original work under CC BY-NC-SA 4.0 (LICENSE-CONTENT.md). The
 * game's name is a reserved trademark either way (TRADEMARKS.md).
 */
const ORIGINAL = { source: 'original', licence: 'CC-BY-NC-SA-4.0' } as const;

export const licences: Readonly<
  Record<UiKey, { readonly source: string; readonly licence: Licence }>
> = {
  'game.name': ORIGINAL,
  'shell.comingSoon': ORIGINAL,
  'shell.next': ORIGINAL,
  'shell.followRoadmap': ORIGINAL,
  'shell.joinLaunchList': ORIGINAL,
  'save.restored': ORIGINAL,
  'save.allDamaged': ORIGINAL,
  'save.startNew': ORIGINAL,
  'save.keepAndClose': ORIGINAL,
  'number.timesTenToThe': ORIGINAL,
  'start.course': ORIGINAL,
  'start.learnIndonesian': ORIGINAL,
  'start.learnEnglish': ORIGINAL,
  'start.language': ORIGINAL,
  'start.play': ORIGINAL,
  'language.en': ORIGINAL,
  'language.id': ORIGINAL,
  'break.message': ORIGINAL,
  'break.keepPlaying': ORIGINAL,
  'settings.open': ORIGINAL,
  'settings.title': ORIGINAL,
  'settings.close': ORIGINAL,
  'settings.notation': ORIGINAL,
  'settings.notationHelp': ORIGINAL,
  'settings.notation.words': ORIGINAL,
  'settings.notation.short': ORIGINAL,
  'settings.notation.scientific': ORIGINAL,
  'settings.breakReminder': ORIGINAL,
  'settings.breakReminderHelp': ORIGINAL,
  'settings.motion': ORIGINAL,
  'settings.motionHelp': ORIGINAL,
  'settings.motion.system': ORIGINAL,
  'settings.motion.reduce': ORIGINAL,
  'settings.motion.full': ORIGINAL,
  'settings.textSize': ORIGINAL,
  'settings.textSizeHelp': ORIGINAL,
  'settings.readableFont': ORIGINAL,
  'settings.readableFontHelp': ORIGINAL,
  'play.understanding': ORIGINAL,
  'play.insight': ORIGINAL,
  'tab.encounters': ORIGINAL,
  'tab.words': ORIGINAL,
  'tab.review': ORIGINAL,
  'tab.upgrades': ORIGINAL,
  'tab.journeys': ORIGINAL,
  'tab.culture': ORIGINAL,
  'tab.goal': ORIGINAL,
  'play.packFailed': ORIGINAL,
  'settings.openFailed': ORIGINAL,
  'play.tryAgain': ORIGINAL,
};
