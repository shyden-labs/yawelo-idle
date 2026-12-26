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
  'beat.en-id.first-phrase':
    'Morning in Jakarta. Someone smiles and says it: Selamat pagi! Tap it to take it in.',
  'beat.en-id.first-encounter':
    'The warung owner waves you over. Every chat teaches a little more.',
  'beat.en-id.first-word':
    'You picked up terima kasih. Words you keep wait for you in Words.',
  'beat.en-id.review-appears':
    'Terima kasih is slipping away. A quick review keeps it yours.',
  'beat.en-id.upgrades-appear':
    'Your first Insight. Spend it in Upgrades to learn faster.',
  'beat.en-id.first-journey':
    'A short trip out of town begins. Come back in thirty minutes with something to show for it.',
  'beat.en-id.culture-appears':
    'Back from your trip with a story. Read it in Culture.',
  'beat.en-id.set-sail-preview':
    'Bandung is next. Learn enough here, then set sail.',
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
  'beat.en-id.first-phrase':
    'Pagi di Jakarta. Seseorang tersenyum dan mengucapkannya: Selamat pagi! Ketuk untuk mempelajarinya.',
  'beat.en-id.first-encounter':
    'Pemilik warung melambai memanggil Anda. Setiap obrolan mengajarkan sedikit lebih banyak.',
  'beat.en-id.first-word':
    'Anda mendapat kata "terima kasih". Kata yang Anda simpan menunggu Anda di Kata.',
  'beat.en-id.review-appears':
    '"Terima kasih" mulai terlupa. Ulasan singkat menjaganya tetap milik Anda.',
  'beat.en-id.upgrades-appear':
    'Wawasan pertama Anda. Gunakan di Peningkatan untuk belajar lebih cepat.',
  'beat.en-id.first-journey':
    'Perjalanan singkat ke luar kota dimulai. Kembalilah dalam tiga puluh menit dengan sesuatu untuk ditunjukkan.',
  'beat.en-id.culture-appears':
    'Anda kembali dari perjalanan dengan sebuah cerita. Bacalah di Budaya.',
  'beat.en-id.set-sail-preview':
    'Berikutnya Bandung. Belajarlah secukupnya di sini, lalu berlayar.',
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
