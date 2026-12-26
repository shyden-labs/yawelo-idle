import type { Licence, Review } from '@yawelo-idle/content';
import { checkedOn } from './review';

/**
 * Each course story line's mirror in the other UI language (#115 AC2), by
 * course and line id: the en-id lines are English, so their mirrors are
 * Indonesian. id-en's mirrors are #120's. They are kept out of the catalogue,
 * which the first-launch screen loads, so its first paint stays in budget
 * (#123 AC4); the game loads them with the lines.
 */
export interface StoryMirror {
  readonly text: string;
  readonly review: Review;
  readonly source: string;
  readonly licence: Licence;
}

/** Read back by Google (docs/translations/2026-12-26-opening-beats-id.md). */
const checked = checkedOn('2026-12-26T16:46:19Z', '#115');

/** A mirror written for the game: original work (LICENSE-CONTENT.md). */
const mirror = (text: string, review: Review): StoryMirror => ({
  text,
  review,
  source: 'original',
  licence: 'CC-BY-NC-SA-4.0',
});

export const storyMirrors: Readonly<
  Record<'en-id', Readonly<Record<string, StoryMirror>>>
> = {
  'en-id': {
    'first-phrase': mirror(
      'Pagi di Jakarta. Seseorang tersenyum dan mengucapkannya: Selamat pagi! Ketuk untuk mempelajarinya.',
      checked(
        ['wiktionary:selamat pagi', 'wiktionary:ketuk', 'google:en-id'],
        'Morning in Jakarta. Someone smiles and says: Good morning! Tap to learn more.',
        null,
        '“Selamat pagi!” stays in Indonesian in both lines: it is the phrase the player taps. Google read it as “Good morning!” and “mempelajarinya” (learn it) as “learn more”; “take it in” means learn it.',
      ),
    ),
    'first-encounter': mirror(
      'Pemilik warung melambai memanggil Anda. Setiap obrolan mengajarkan sedikit lebih banyak.',
      checked(
        ['wiktionary:warung', 'wiktionary:obrol', 'google:en-id'],
        'The stall owner waves at you. Each conversation teaches you a little more.',
        null,
        'Google read “warung” as “stall”, its usual English; the English line keeps the Indonesian word.',
      ),
    ),
    'first-word': mirror(
      'Anda mendapat kata "terima kasih". Kata yang Anda simpan menunggu Anda di Kata.',
      checked(
        ['wiktionary:terima kasih', 'wiktionary:kata', 'google:en-id'],
        'You get a “thank you.” Your saved words are waiting for you in Words.',
        null,
        '“Kata” is the Words tab’s name in Indonesian. The word the player picked up is quoted, so it reads as a word and not as thanks.',
      ),
    ),
    'review-appears': mirror(
      '"Terima kasih" mulai terlupa. Ulasan singkat menjaganya tetap milik Anda.',
      checked(
        ['wiktionary:ulasan', 'wiktionary:lupa', 'google:en-id'],
        '"Thank you" is starting to get forgotten. Short reviews keep it yours.',
        null,
        'A first draft with “Tinjauan” read back as “overview”; “ulasan”, Google’s own choice for review, reads back as “reviews”.',
      ),
    ),
    'upgrades-appear': mirror(
      'Wawasan pertama Anda. Gunakan di Peningkatan untuk belajar lebih cepat.',
      checked(
        ['wiktionary:wawasan', 'wiktionary:peningkatan', 'google:en-id'],
        'Your first insight. Use it in Boost to learn faster.',
        null,
        '“Wawasan” (insight) names the currency and “Peningkatan” the Upgrades tab. Google read “Peningkatan” as “Boost”, close to Upgrades; the loanword “Upgrade” read back as “Upgrade”, but Wiktionary gives “peningkatan” as improvement.',
      ),
    ),
    'first-journey': mirror(
      'Perjalanan singkat ke luar kota dimulai. Kembalilah dalam tiga puluh menit dengan sesuatu untuk ditunjukkan.',
      checked(
        ['wiktionary:perjalanan', 'wiktionary:kembali', 'google:en-id'],
        'A short trip out of town begins. Return in thirty minutes with something to show.',
        null,
        'Google’s own English-to-Indonesian is nearly the same, word for word.',
      ),
    ),
    'culture-appears': mirror(
      'Anda kembali dari perjalanan dengan sebuah cerita. Bacalah di Budaya.',
      checked(
        ['wiktionary:budaya', 'wiktionary:cerita', 'google:en-id'],
        'You return from your travels with a story. Read it in Culture.',
        null,
        '“Budaya” is the Culture tab’s name. A first draft without “Anda” read back without its subject; Google’s own rendering starts with “Anda kembali”, and so does this.',
      ),
    ),
    'set-sail-preview': mirror(
      'Berikutnya Bandung. Belajarlah secukupnya di sini, lalu berlayar.',
      checked(
        ['wiktionary:berlayar', 'wiktionary:cukup', 'google:en-id'],
        'Next up is Bandung. Learn enough here, then set sail.',
        null,
        '“Berlayar” is set sail, the name of the move to the next destination.',
      ),
    ),
  },
};
