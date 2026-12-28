/**
 * The game's UI strings in English and Indonesian (#104; spec §6.3, §8). The
 * English is the source; `id` must hold every key `en` does, so a missing or
 * unknown key fails to compile. Each `id` string's evidence is in
 * ./review.ts, and a string the same in both is allow-listed in
 * ./same-in-both.ts. A `{slot}` is filled by `t` or split out by `parts`.
 */
export const en = {
  'game.name': 'Yawelo Idle',
  'shell.comingSoon': 'Coming soon.',
  'shell.next': '{roadmap} or {launchList}.',
  'shell.followRoadmap': 'Follow the roadmap',
  'shell.joinLaunchList': 'join the launch list',
  'save.restored':
    'Your latest save was damaged, so the backup saved {when} was loaded.',
  'save.allDamaged': 'Your save and all its backups are damaged.',
  'save.startNew': 'Start a new game',
  'save.keepAndClose': 'Keep the damaged save and close',
  'number.timesTenToThe': '{mantissa} times ten to the power of {exponent}',
  'start.course': 'What do you want to learn?',
  'start.learnIndonesian': 'Learn Indonesian',
  'start.learnEnglish': 'Learn English',
  'start.language': 'Game language',
  'start.play': 'Start playing',
  'language.en': 'English',
  'language.id': 'Bahasa Indonesia',
  'break.message':
    "You've been playing for an hour. A short break might feel good.",
  'break.keepPlaying': 'Keep playing',
  'settings.open': 'Settings',
  'settings.title': 'Settings',
  'settings.close': 'Done',
  'settings.notation': 'Big numbers',
  'settings.notationHelp': 'How large numbers are written.',
  'settings.notation.words': 'Words (1.2 million)',
  'settings.notation.short': 'Short (1.2M)',
  'settings.notation.scientific': 'Scientific (1.2e6)',
  'settings.breakReminder': 'Break reminder',
  'settings.breakReminderHelp': 'After an hour of play, suggest a short break.',
} as const;

export type UiKey = keyof typeof en;
export type UiLocale = 'en' | 'id';

export const id: Record<UiKey, string> = {
  'game.name': 'Yawelo Idle',
  'shell.comingSoon': 'Segera hadir.',
  'shell.next': '{roadmap} atau {launchList}.',
  'shell.followRoadmap': 'Ikuti peta jalan',
  'shell.joinLaunchList': 'bergabung dengan daftar peluncuran',
  'save.restored':
    'Data simpanan terakhir Anda rusak, jadi cadangan yang disimpan {when} telah dimuat.',
  'save.allDamaged': 'Data simpanan Anda dan semua cadangannya rusak.',
  'save.startNew': 'Mulai permainan baru',
  'save.keepAndClose': 'Pertahankan data simpanan yang rusak dan tutup',
  'number.timesTenToThe': '{mantissa} kali sepuluh pangkat {exponent}',
  'start.course': 'Apa yang ingin Anda pelajari?',
  'start.learnIndonesian': 'Belajar bahasa Indonesia',
  'start.learnEnglish': 'Belajar bahasa Inggris',
  'start.language': 'Bahasa permainan',
  'start.play': 'Mulai bermain',
  'language.en': 'English',
  'language.id': 'Bahasa Indonesia',
  'break.message':
    'Anda sudah bermain selama satu jam. Istirahat sebentar mungkin terasa menyenangkan.',
  'break.keepPlaying': 'Lanjutkan bermain',
  'settings.open': 'Pengaturan',
  'settings.title': 'Pengaturan',
  'settings.close': 'Selesai',
  'settings.notation': 'Angka besar',
  'settings.notationHelp': 'Cara penulisan angka yang besar.',
  'settings.notation.words': 'Kata (1,2 juta)',
  'settings.notation.short': 'Singkat (1,2 jt)',
  'settings.notation.scientific': 'Ilmiah (1,2e6)',
  'settings.breakReminder': 'Pengingat istirahat',
  'settings.breakReminderHelp':
    'Setelah satu jam bermain, sarankan istirahat sebentar.',
};

const catalogues: Readonly<Record<UiLocale, Record<UiKey, string>>> = {
  en,
  id,
};

/** One piece of a template: plain text, or the name of a slot. */
export type Part = { text: string } | { slot: string };

const SLOT = /\{([A-Za-z]+)\}/g;

/** The `{slot}` names in a template, in order. */
export function slots(template: string): string[] {
  return [...template.matchAll(SLOT)].map((match) => match[1] ?? '');
}

/** The string for `key` in `locale`, each `{slot}` filled from `values`. */
export function t(
  locale: UiLocale,
  key: UiKey,
  values: Readonly<Record<string, string>> = {},
): string {
  return catalogues[locale][key].replace(SLOT, (_, name: string) => {
    const value = values[name];
    if (value === undefined)
      throw new Error(`t: ${key} (${locale}) needs a value for {${name}}`);
    return value;
  });
}

/** The string for `key` in `locale`, split into text and slots. */
export function parts(locale: UiLocale, key: UiKey): Part[] {
  const template = catalogues[locale][key];
  const result: Part[] = [];
  let at = 0;
  for (const match of template.matchAll(SLOT)) {
    if (match.index > at)
      result.push({ text: template.slice(at, match.index) });
    result.push({ slot: match[1] ?? '' });
    at = match.index + match[0].length;
  }
  if (at < template.length) result.push({ text: template.slice(at) });
  return result;
}
