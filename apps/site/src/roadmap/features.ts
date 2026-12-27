/**
 * What each stage of the voyage brings (#1068 AC5), approved by Shyden on
 * 2026-11-22 (comment on #1068; option 1 of the island-features gallery).
 * Shipyard (M0) and The engine (M1) share one line. Indonesian with Google
 * Cloud Translation read-back: docs/translations/2026-11-22-roadmap-map-id.md.
 * The culture cards line (#1320) and the homecoming line (#1410), approved by
 * Shyden on 2026-12-27: docs/translations/2026-12-27-roadmap-cards-homecoming-id.md.
 */
import { currencies as learningIndonesian } from '../../../../packages/content/courses/en-id.json';
import { currencies as learningEnglish } from '../../../../packages/content/courses/id-en.json';
import type { Locale } from '../i18n';

/** A course's own name for its souvenirs (#1410 AC1): read, never typed. */
const souvenirs = (of: readonly { id: string; name: string }[]): string => {
  const found = of.find((each) => each.id === 'souvenirs');
  if (found === undefined) throw new Error('a course has no souvenirs');
  return found.name;
};

export type Milestone = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const BEHIND_EN =
  'Behind the scenes: the tools and the game engine everything else is built on.';
const BEHIND_ID =
  'Di balik layar: alat-alat dan mesin game yang menjadi dasar semua bagian lainnya.';

export const FEATURES: Record<Locale, Record<Milestone, readonly string[]>> = {
  en: {
    0: [BEHIND_EN],
    1: [BEHIND_EN],
    2: ['Learn real words while you play'],
    3: [
      'A cosy idle game to come back to',
      'Words that stick',
      'Journeys and culture',
      "Every place on the voyage has culture cards to collect: short, true facts, each with new words to pick up. Learning Indonesian, you'll find Gudeg and the Angklung in Java. Learning English, Fish and chips and Bonfire Night in England.",
      'Music and sound',
      'Play your way',
    ],
    4: ['Never lose your progress'],
    5: ['Leaderboards and friends'],
    6: [
      'More of the world',
      'Grammar, achievements and the finale',
      `The voyage doesn't end at the last stop. Come home with your ${souvenirs(learningIndonesian)}, then set out again with bigger goals, keeping every word you've learned.`,
      'Free to play in your browser',
    ],
    7: ['Desktop and phone apps'],
    8: ['In the stores'],
  },
  id: {
    0: [BEHIND_ID],
    1: [BEHIND_ID],
    2: ['Pelajari kata-kata sungguhan sambil bermain'],
    3: [
      'Game idle yang nyaman untuk dikunjungi lagi dan lagi',
      'Kata-kata yang melekat di ingatan',
      'Perjalanan dan budaya',
      'Setiap persinggahan dalam pelayaran punya kartu budaya untuk dikumpulkan: fakta singkat dan benar, masing-masing dengan kata-kata baru untuk dipelajari. Saat belajar bahasa Indonesia, Anda akan menemukan Gudeg dan Angklung di Jawa. Saat belajar bahasa Inggris, Fish and chips dan Bonfire Night di Inggris.',
      'Musik dan suara',
      'Bermain sesuai cara Anda',
    ],
    4: ['Progres Anda tidak akan pernah hilang'],
    5: ['Papan peringkat dan teman'],
    6: [
      'Lebih banyak bagian dunia',
      'Tata bahasa, pencapaian, dan babak akhir',
      `Pelayaran tidak berakhir di persinggahan terakhir. Pulanglah dengan ${souvenirs(learningEnglish)} Anda, lalu berlayar lagi dengan target yang lebih besar, tanpa kehilangan satu pun kata yang sudah Anda pelajari.`,
      'Gratis dimainkan di peramban Anda',
    ],
    7: ['Aplikasi desktop dan ponsel'],
    8: ['Tersedia di toko aplikasi'],
  },
};
