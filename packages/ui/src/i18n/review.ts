import type { Review } from '@yawelo-idle/content';
import type { UiKey } from './catalogue';

/**
 * Each Indonesian UI string's review block (#104 AC4, AC6), #51's shape and
 * evidence rule: two sources, a Google back-translation, and a label audit
 * for text of three words or fewer. The English is the source text.
 */
/** A maker of blocks Claude checked at `at` for `ticket`, each recorded in docs/translations/. */
const checkedOn =
  (at: string, ticket: string) =>
  (
    sources: readonly string[],
    backTranslation: string,
    labelAudit: string | null,
    notes: string,
  ): Review => ({
    status: 'claude-checked',
    reviewer: 'claude',
    reviewedAt: at,
    notes,
    sources: [...sources],
    backTranslation,
    labelAudit,
    history: [{ at, by: 'claude', change: `Drafted and checked (${ticket}).` }],
  });

/** The shell's lines (docs/translations/2026-11-14-ui-catalogue-id.md). */
const checked = checkedOn('2026-11-14T06:25:00Z', '#104');

/** The save notice's lines (docs/translations/2026-11-17-save-notice-id.md). */
const checkedSave = checkedOn('2026-11-16T23:18:37Z', '#160');

/** The first-launch screen's lines (docs/translations/2026-12-26-start-screen-id.md). */
const checkedStart = checkedOn('2026-12-26T13:35:00Z', '#127');

/** The break reminder (docs/translations/2026-12-27-break-reminder-id.md). */
const checkedBreak = checkedOn('2026-12-27T14:45:00Z', '#1415');

/** The Settings dialog, slice 1 (docs/translations/2026-12-28-settings-id.md). */
const checkedSettings = checkedOn('2026-12-28T13:19:00Z', '#144');

/** The number formatter's spoken form (docs/translations/2026-12-26-number-notation-id.md). */
const checkedNumber = checkedOn('2026-12-26T09:20:00Z', '#129');

/** The unfolding screen's words (docs/translations/2026-12-29-unfolding-id.md). */
const checkedUnfolding = checkedOn('2026-12-29T14:51:00Z', '#130');

/** The play screen's failed-download message (docs/translations/2026-12-30-pack-failed-id.md). */
const checkedPackFailed = checkedOn('2026-12-29T18:13:53Z', '#1510');

export const review: Readonly<Record<UiKey, Review>> = {
  'game.name': checked(
    ['operator:do-not-translate', 'site-copy:titles.home'],
    'Yawelo Idle',
    'The game’s name: never translated, and the site’s Indonesian title already uses it unchanged.',
    'A name, the same in both languages (same-in-both.ts).',
  ),
  'shell.comingSoon': checked(
    ['kbbi:segera', 'kbbi:hadir', 'site-copy:comingSoon'],
    'Coming soon.',
    '“Segera hadir” is the usual Indonesian “coming soon” on a page; the site and the holding page already ship it, approved by Shyden 2026-10-16 (#621).',
    'KBBI: segera “lekas, cepat”; hadir “ada, datang”.',
  ),
  'shell.next': checked(
    ['kbbi:atau', 'wiktionary:atau'],
    '{roadmap} or {launchList} .',
    'Only “atau” (or) is text; the two slots are the links, each checked as its own key. Google spaced the full stop; the text has none.',
    'KBBI: atau “kata penghubung untuk menandai pilihan”.',
  ),
  'shell.followRoadmap': checked(
    ['kbbi:ikut', 'kbbi:peta-jalan', 'site-copy:titles.roadmap'],
    'Follow the road map',
    'A link label opening the roadmap page, whose Indonesian title is already “Peta jalan”; “Ikuti” is the imperative of mengikuti, as in “Ikuti kami”.',
    'KBBI: peta jalan “peta panduan”; ikut “melakukan sesuatu sebagaimana dikerjakan orang lain”.',
  ),
  'shell.joinLaunchList': checked(
    [
      'kbbi:bergabung',
      'kbbi:daftar',
      'kbbi:peluncuran',
      'site-copy:LEGAL.id.privacy',
    ],
    'join the launch list',
    null,
    'Lower case: it follows “atau” mid-sentence. “Daftar peluncuran” is the site’s shipped term for the launch list.',
  ),
  'save.restored': checkedSave(
    [
      'kbbi:simpanan',
      'kbbi:rusak',
      'kbbi:cadangan',
      'kbbi:muat',
      'wiktionary:cadangan',
    ],
    'Your last save data was corrupted, so the saved backup {when} was loaded.',
    null,
    'KBBI: simpanan “barang yang disimpan”; rusak “sudah tidak sempurna”; cadangan “barang yang disediakan untuk keperluan kelak”; dimuat, passive of memuat. {when} is Intl.RelativeTimeFormat’s “5 menit yang lalu”.',
  ),
  'save.allDamaged': checkedSave(
    ['kbbi:simpanan', 'kbbi:rusak', 'kbbi:cadangan', 'wiktionary:rusak'],
    'Your saved data and all backups are damaged.',
    null,
    'Shown when every copy fails its check; the player then chooses, nothing is reset.',
  ),
  'save.startNew': checkedSave(
    ['kbbi:mulai', 'kbbi:permainan', 'wiktionary:permainan'],
    'Start a new game',
    'A button label: read back exactly as “Start a new game”. “Mulai” is the usual imperative on a start button; “permainan” is the KBBI noun for a game.',
    'KBBI: mulai “awal; permulaan”; permainan “sesuatu yang digunakan untuk bermain”.',
  ),
  'save.keepAndClose': checkedSave(
    ['kbbi:pertahankan', 'kbbi:tutup', 'kbbi:rusak', 'wiktionary:tutup'],
    'Retain corrupted save data and close it',
    null,
    'Google read “tutup” as “close it”; the button closes the game, keeping the damaged save untouched.',
  ),
  'number.timesTenToThe': checkedNumber(
    ['kbbi:pangkat', 'kbbi:kali', 'google:en-id'],
    '{mantissa} times ten to the power {exponent}',
    null,
    'What a screen reader says for a number too big or too small for words, such as 1.5e400 (#129 AC3). KBBI: pangkat, in mathematics, a number multiplied by itself; kali “perbanyakan”. Google’s own English-to-Indonesian is the same text, word for word.',
  ),
  'start.course': checkedStart(
    ['kbbi:mempelajari', 'google:en-id'],
    'What do you want to learn?',
    null,
    'The course question on the first-launch screen (#127 AC1). Google’s own English-to-Indonesian used the informal kamu; Anda keeps the register of the game’s other strings. KBBI: mempelajari “belajar (sesuatu) dengan sungguh-sungguh”.',
  ),
  'start.learnIndonesian': checkedStart(
    ['kbbi:belajar', 'google:en-id'],
    'Learn Indonesian',
    'A choice label for the en-id course: “Belajar” (learn) plus the language’s name, as in the course’s own description; bahasa in lower case as the game’s other Indonesian writes it.',
    'KBBI: belajar “berusaha memperoleh kepandaian atau ilmu”. Google capitalised Bahasa.',
  ),
  'start.learnEnglish': checkedStart(
    ['kbbi:belajar', 'google:en-id'],
    'Learn English',
    'A choice label for the id-en course: “Belajar” (learn) plus “bahasa Inggris”, the usual Indonesian name for English.',
    'KBBI: belajar “berusaha memperoleh kepandaian atau ilmu”. Google capitalised Bahasa.',
  ),
  'start.language': checkedStart(
    ['kbbi:permainan', 'google:en-id'],
    'Game language',
    'A group label above the two language choices: bahasa (language) of the permainan (game), the same words Google chose.',
    'KBBI: permainan “sesuatu yang digunakan untuk bermain”.',
  ),
  'start.play': checkedStart(
    ['kbbi:mulai', 'kbbi:bermain', 'google:en-id'],
    'Start playing',
    'The button that starts the game after the choices; “Mulai” as in the catalogue’s “Mulai permainan baru”.',
    'KBBI: mulai “mengawali berbuat”; bermain “melakukan sesuatu untuk bersenang-senang”.',
  ),
  'language.en': checkedStart(
    ['site-copy:languageName', 'google:id-en'],
    'English',
    'English’s own name, shown untranslated in both UIs so an English reader finds it (same-in-both.ts).',
    'An endonym: not translated; the site’s language switch shows the same name (apps/site/src/copy.ts, languageName).',
  ),
  'language.id': checkedStart(
    ['site-copy:languageName', 'google:id-en'],
    'Indonesian',
    'Indonesian’s own name, “Bahasa Indonesia”, shown untranslated in both UIs so an Indonesian reader finds it (same-in-both.ts).',
    'An endonym: not translated; the site’s language switch shows the same name (apps/site/src/copy.ts, languageName). Google reads it back as Indonesian.',
  ),
  'break.message': checkedBreak(
    ['kbbi:istirahat', 'kbbi:sebentar', 'kbbi:senang', 'google:en-id'],
    "You've been playing for an hour. A short break might be nice.",
    null,
    'Anda as in the other strings; sebentar is the plainer word for a short while, where Google’s own rendering chose sejenak with the same meaning.',
  ),
  'break.keepPlaying': checkedBreak(
    ['kbbi:lanjut', 'kbbi:main', 'google:en-id'],
    'Continue playing',
    'The reminder’s one button, read next to its message; no other button uses the same words.',
    'KBBI: melanjutkan “meneruskan”; bermain “melakukan sesuatu untuk bersenang-senang”. Google’s own rendering was Teruslah bermain; -lah adds urging the English does not have.',
  ),
  'settings.open': checkedSettings(
    ['kbbi:atur', 'google:en-id'],
    'Arrangement',
    'In context: “Buka Pengaturan untuk mengubah cara angka besar ditulis.” → “Go to Settings to change how capital numbers are written.”; “Tombol Pengaturan ada di pojok atas layar.” → “The Settings button is in the top corner of the screen.” The button that opens Settings; the dialog it opens has the same name.',
    'KBBI: pengaturan “proses, cara, perbuatan mengatur”. Google’s own rendering of “Settings” is Pengaturan.',
  ),
  'settings.title': checkedSettings(
    ['kbbi:atur', 'google:en-id'],
    'Arrangement',
    'In context: “Buka Pengaturan untuk mengubah cara angka besar ditulis.” → “Go to Settings to change how capital numbers are written.”; “Tombol Pengaturan ada di pojok atas layar.” → “The Settings button is in the top corner of the screen.” The dialog’s title, the same word as the button that opens it.',
    'KBBI: pengaturan “proses, cara, perbuatan mengatur”. Google’s own rendering of “Settings” is Pengaturan.',
  ),
  'settings.close': checkedSettings(
    ['kbbi:selesai', 'google:en-id'],
    'Finished',
    'In context: “Ketuk Selesai untuk menutup Pengaturan.” → “Tap Done to close Settings.” The dialog’s one button.',
    'KBBI: selesai “sudah jadi (tentang sesuatu yang dibuat); habis dikerjakan”. Google’s own rendering of “Done” is Selesai.',
  ),
  'settings.notation': checkedSettings(
    ['kbbi:angka', 'google:en-id'],
    'Big numbers',
    'The notation group’s legend, read with its description below it; Google’s own rendering is the same.',
    'KBBI: angka “tanda atau lambang sebagai pengganti bilangan; nomor”.',
  ),
  'settings.notationHelp': checkedSettings(
    ['kbbi:tulis', 'kbbi:angka', 'google:en-id'],
    'How to write large numbers.',
    null,
    'KBBI: penulisan “proses, cara, perbuatan menulis atau menuliskan”. Google’s own rendering drops yang; yang keeps besar on the numbers.',
  ),
  'settings.notation.words': checkedSettings(
    ['kbbi:kata', 'google:en-id'],
    'Words (1.2 million)',
    'A choice in the notation group, its example as the formatter prints it in Indonesian (1,23 juta).',
    'KBBI: kata “unsur bahasa yang diucapkan atau dituliskan …”. Google’s own rendering is the same.',
  ),
  'settings.notation.short': checkedSettings(
    ['kbbi:singkat', 'google:en-id'],
    'Short (1.2 million)',
    'A choice in the notation group; jt is the formatter’s abbreviation of juta, which Google expanded.',
    'KBBI: singkat “pendek (tentang umur, waktu, dan sebagainya)”. Google’s own rendering, Film pendek, read Short as a short film.',
  ),
  'settings.notation.scientific': checkedSettings(
    ['kbbi:ilmiah', 'google:en-id'],
    'Scientific (1,2e6)',
    'A choice in the notation group, its example with the Indonesian decimal comma the formatter prints.',
    'KBBI: ilmiah “bersifat ilmu; secara ilmu pengetahuan …”. Google’s own rendering is the same word.',
  ),
  'settings.breakReminder': checkedSettings(
    ['kbbi:ingat', 'kbbi:istirahat', 'google:en-id'],
    'Break reminder',
    'The switch’s label, read with its description; Google gives the same words both ways.',
    'KBBI: ingat “berada dalam pikiran; tidak lupa”; pengingat is its peng- noun, which the edition read has no entry for. istirahat as in the break reminder.',
  ),
  'settings.breakReminderHelp': checkedSettings(
    ['kbbi:saran', 'kbbi:sebentar', 'google:en-id'],
    'After an hour of playing, suggest taking a short break.',
    null,
    'KBBI: menyarankan “memberikan saran (anjuran dan sebagainya); menganjurkan”. sebentar as in the break reminder, where Google chose sejenak.',
  ),
  'play.understanding': checkedUnfolding(
    ['kbbi:paham', 'google:en-id'],
    'Understanding',
    'A currency name, one word; Google reads it back as the English.',
    'KBBI: pemahaman “proses, cara, perbuatan memahami atau memahamkan”. Google’s own rendering is Memahami, the verb; the noun suits a currency name.',
  ),
  'play.insight': checkedUnfolding(
    ['kbbi:wawas', 'google:en-id'],
    'Outlook',
    'A currency name, one word; Google’s read-back Outlook is a near sense, and its own en→id is the same word.',
    'KBBI: wawasan “hasil mewawas; tinjauan; pandangan”. Google’s own rendering is the same word.',
  ),
  'tab.encounters': checkedUnfolding(
    ['kbbi:temu', 'google:en-id'],
    'Meeting',
    'A tab name, one word; read alone Google gives Meeting, a sense of the same word, and its own en→id is the same word.',
    'KBBI: pertemuan “perbuatan (hal dan sebagainya) bertemu; perjumpaan”. Google’s own rendering is the same word.',
  ),
  'tab.words': checkedUnfolding(
    ['kbbi:kata', 'google:en-id'],
    'Say',
    'A tab name, one word; alone Google reads Kata as the verb Say, but as a tab beside the others it names words, as KBBI’s noun sense does; Google’s own Kata-kata is the plural, longer for a tab.',
    'KBBI: kata “unsur bahasa yang diucapkan atau dituliskan yang merupakan perwujudan kesatuan perasaan dan pikiran …”. The Settings dialog already uses Kata for Words.',
  ),
  'tab.review': checkedUnfolding(
    ['kbbi:ulang', 'google:en-id'],
    'Repeat',
    'A tab name, one word, the imperative of mengulangi: the tab is where the player goes over words again, so Repeat is the intended sense; Google’s own Tinjauan means a review of a document.',
    'KBBI: mengulangi “beberapa kali atau selalu mengulang; melakukan kembali hal yang dahulu”; ulangi is its imperative form, which KBBI has no separate entry for.',
  ),
  'tab.upgrades': checkedUnfolding(
    ['kbbi:tingkat', 'google:en-id'],
    'Improvement',
    'A tab name, one word; Google reads it back as Improvement and its own en→id is the same word.',
    'KBBI: peningkatan “proses, cara, perbuatan meningkatkan (usaha, kegiatan, dan sebagainya)”. Google’s own rendering is the same word.',
  ),
  'tab.journeys': checkedUnfolding(
    ['kbbi:jalan', 'google:en-id'],
    'Journey',
    'A tab name, one word; Google reads it back as Journey and its own en→id is the same word.',
    'KBBI: perjalanan “perihal (cara, gerakan, dan sebagainya) berjalan”. Google’s own rendering is the same word.',
  ),
  'tab.culture': checkedUnfolding(
    ['kbbi:budaya', 'google:en-id'],
    'Culture',
    'A tab name, one word; Google gives the same word both ways.',
    'KBBI: budaya “pikiran; akal budi”. Google’s own rendering is the same word.',
  ),
  'tab.goal': checkedUnfolding(
    ['kbbi:layar', 'google:en-id'],
    'Sail',
    'The goal tab, named Set Sail as Shyden approved (2026-12-29); one word, Google’s own en→id of Set Sail is the same word and reads back as Sail.',
    'KBBI: berlayar “memakai (menggunakan) layar”, the usual verb for setting off by ship.',
  ),
  'play.packFailed': checkedPackFailed(
    ['kbbi:muat', 'kbbi:periksa', 'kbbi:coba', 'google:en-id'],
    'The course could not be loaded. Please check your connection and try again.',
    null,
    'Google’s own en→id is the same sentence. KBBI III (read at kbbi.web.id, 2026-12-30; the official site did not resolve): periksa “lihat dengan teliti”; coba (v) “silakan; sudilah; tolong (untuk menghaluskan suruhan atau ajakan)”. Dimuat, passive of memuat, as in save.restored.',
  ),
  'play.tryAgain': checkedPackFailed(
    ['kbbi:coba', 'google:en-id'],
    'Try again',
    'A button label, two words: read back exactly as “Try again”, and Google’s own en→id is the same words.',
    'KBBI III (read at kbbi.web.id, 2026-12-30): coba (v) “silakan; sudilah; tolong (untuk menghaluskan suruhan atau ajakan)”. Google’s own en→id of Try again is Coba lagi.',
  ),
};
