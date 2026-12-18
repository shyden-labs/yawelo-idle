/**
 * The scaffold's words, in both languages. The English the operator approved
 * (#334) is read from `COPY_EN`, its one home; the rest are placeholders
 * until the home page is built from that copy (#335), and the Indonesian
 * until it is translated with its D18 evidence (#338). Dev is
 * behind its door until then, and production waits for both (epic #331).
 *
 * The production holding page (#621) shows only `comingSoon`, `tagline`, the
 * 404 lines and `homeLink`. Their Indonesian was read back by Google Cloud
 * Translation and approved by the operator on 2026-10-16
 * (docs/translations/2026-10-16-holding-page-id.md).
 */
import { COPY_EN } from './copy-en';
import type { LegalLocale, LegalPage, Locale, LocalisedPage } from './i18n';

/**
 * The voyage map's labels (#827). Placeholder English, not yet approved by
 * Shyden; his approval, then the Indonesian with its D18 evidence, is #830.
 * Until then both locales carry this English: dev is behind its door and
 * production waits for #830. `{n}` and `{points}` are filled in by the page.
 */
export interface VoyageCopy {
  intro: string;
  /** What "launch" means (#830). */
  launch: string;
  /** How to read the percentage, the points and the date (#830). */
  howToRead: string;
  /**
   * On a page whose board text stays English, a line saying so in the
   * page's language (#830); null where nothing is in another language.
   */
  englishNote: string | null;
  /** For a visitor without JavaScript (#1104; Shyden, 2026-11-27). */
  needsScript: string;
  islandsLabel: string;
  status: {
    done: string;
    partDone: string;
    notStarted: string;
  };
  ship: string;
  built: string;
  left: string;
  nothingYet: string;
  points: string;
  behindTheScenes: string;
  other: string;
  /** An island whose epic has no Public title yet (#844). */
  unnamedIsland: string;
  unnamedNoMilestone: string;
  /** Whether the page is kept current over the live socket (#829). */
  live: string;
  notLive: string;
  summary: SummaryCopy;
}

/** The roadmap's summary (#828): placeholders until #830's approved copy. */
export interface SummaryCopy {
  heading: string;
  byTickets: string;
  byEffort: string;
  effortUnavailable: string;
  eta: string;
  noEta: string;
  confidence: { high: string; medium: string; low: string };
  measured: string;
  assumedClosed: string;
  left: string;
  island: string;
  stories: string;
  points: string;
  other: string;
  total: string;
  shipped: string;
  nothingShipped: string;
  waiting: string;
  waitingUnnamed: string;
  nothingWaiting: string;
  updated: string;
}

const VOYAGE_PLACEHOLDER: VoyageCopy = {
  intro: COPY_EN.roadmap.intro.text,
  launch: COPY_EN.roadmap.launch.text,
  howToRead: COPY_EN.roadmap.howToRead.text,
  englishNote: null,
  needsScript: 'The map needs JavaScript to show.',
  islandsLabel: 'The voyage to launch',
  status: {
    done: 'Done',
    partDone: 'Part done',
    notStarted: 'Not started',
  },
  ship: 'The ship is here',
  built: 'What’s built',
  left: 'What’s left',
  nothingYet: 'Nothing yet.',
  points: '{n} points',
  behindTheScenes: 'plus {n} behind-the-scenes improvements',
  other: 'Other work, on no island: {n} stories and {points} points left',
  unnamedIsland: 'Milestone {n}',
  unnamedNoMilestone: 'More to come',
  live: 'Live: changes on the board show here as they happen.',
  notLive: 'Not live: this is the board as it was when the page loaded.',
  summary: {
    heading: 'Where the voyage stands',
    byTickets: '{percent}% of stories done ({closed} of {total})',
    byEffort: '{points} points of work left',
    effortUnavailable:
      'Points left: not every story is sized yet ({scored} of {open})',
    eta: 'At the last week’s pace, done around {date} ({confidence} confidence)',
    noEta: 'No date yet: nothing was finished in the last week',
    confidence: { high: 'high', medium: 'medium', low: 'low' },
    measured:
      'Measured: what is done, and the pace of the last 7 days. Assumed: that pace holds, before any outside waits.',
    assumedClosed:
      '{n} finished stories were never sized; each counts as the average, {mean} points.',
    left: 'What’s left, by island',
    island: 'Island',
    stories: 'Stories',
    points: 'Points',
    other: 'Other work',
    total: 'Total',
    shipped: 'Recently shipped',
    nothingShipped: 'Nothing shipped yet.',
    waiting: 'Waiting on decisions',
    waitingUnnamed: '{n} not yet described',
    nothingWaiting: 'Nothing is waiting on a decision.',
    updated: 'Updated {n} s ago',
  },
};

/** The voyage map's words (#1068): `{percent}` and `{year}` are filled by `fill`. */
export interface MapCopy {
  label: string;
  done: string;
  underWay: string;
  notStarted: string;
  brings: string;
  close: string;
  bar: string;
  season1: string;
  season2: string;
  seasonNote: string;
  /** When the board shown was read: `{date}`, `{time}` and `{zone}` (#1074). */
  lastUpdated: string;
  /** The Indonesian page's note that island names stay English; null in English. */
  islandNamesNote: string | null;
}

export interface Copy {
  /** The language's own name, shown on the switcher that leads to it. */
  languageName: string;
  devStrip: string;
  comingSoon: string;
  /** The hero tagline (#334), shown on the holding page (#621). */
  tagline: string;
  titles: Record<LocalisedPage, string>;
  /**
   * The one translated line the English legal page carries for readers of
   * this language when it has no legal text of its own (#925, #928).
   */
  englishOnlyNote: string;
  notFoundTitle: string;
  notFoundBody: string;
  homeLink: string;
  /** The production coming-soon page's link to the roadmap (#425 AC6). */
  roadmapLink: string;
  voyage: VoyageCopy;
  support: SupportCopy;
  map: MapCopy;
}

/** The support and ticket pages' own words around ShyDesk's piece (#860). */
export interface SupportCopy {
  intro: string;
  /** Shown when ShyDesk's piece did not load. */
  failed: string;
  ticketIntro: string;
}

export const COPY: Record<Locale, Copy> = {
  en: {
    languageName: 'English',
    devStrip: COPY_EN.devStrip.text,
    comingSoon: COPY_EN.hero.badge.text,
    tagline: COPY_EN.hero.tagline.text,
    titles: {
      home: 'Yawelo Idle',
      roadmap: COPY_EN.roadmap.title.text,
      support: COPY_EN.support.title.text,
      supportTicket: COPY_EN.support.ticketTitle.text,
    },
    englishOnlyNote: 'This page is available in English only.',
    notFoundTitle: COPY_EN.notFound.title.text,
    notFoundBody: COPY_EN.notFound.body.text,
    homeLink: COPY_EN.notFound.home.text,
    roadmapLink: COPY_EN.holding.roadmapLink.text,
    voyage: VOYAGE_PLACEHOLDER,
    support: {
      intro: COPY_EN.support.intro.text,
      failed: COPY_EN.support.failed.text,
      ticketIntro: COPY_EN.support.ticketIntro.text,
    },
    map: {
      label: COPY_EN.map.label.text,
      done: COPY_EN.map.done.text,
      underWay: COPY_EN.map.underWay.text,
      notStarted: COPY_EN.map.notStarted.text,
      brings: COPY_EN.map.brings.text,
      close: COPY_EN.map.close.text,
      bar: COPY_EN.map.bar.text,
      season1: COPY_EN.map.season1.text,
      season2: COPY_EN.map.season2.text,
      seasonNote: COPY_EN.map.seasonNote.text,
      lastUpdated: COPY_EN.map.lastUpdated.text,
      islandNamesNote: null,
    },
  },
  id: {
    languageName: 'Bahasa Indonesia',
    // Each line read back by Google Cloud Translation
    // (docs/translations/2026-11-22-roadmap-map-id.md, #1068).
    map: {
      label: 'Pelayaran menuju peluncuran',
      done: 'Selesai',
      underWay: 'Sedang berjalan, {percent}% selesai',
      notStarted: 'Belum dimulai',
      brings: 'Yang dihadirkan tahap ini',
      close: 'Tutup',
      bar: '{percent}% pekerjaan menuju peluncuran sudah selesai',
      season1: 'Perkiraan peluncuran: paruh pertama {year}',
      season2: 'Perkiraan peluncuran: paruh kedua {year}',
      seasonNote:
        'Ini perkiraan, bukan janji. Perkiraan ini bisa berubah selama game dibangun: beberapa bagian memakan waktu lebih lama dari rencana, dan ide dari pemain bisa menambah pekerjaan baru.',
      // docs/translations/2026-11-23-roadmap-updated-id.md (#1074): Google
      // read-back "Last updated {date}, {time} {zone}".
      lastUpdated: 'Terakhir diperbarui {date}, {time} {zone}',
      islandNamesNote: 'Nama pulau di halaman ini tetap dalam bahasa Inggris.',
    },
    // Google read-back 2026-11-12 (#957): "In development: what you see may
    // change, and the released game may be completely different."
    devStrip:
      'Dalam pengembangan: yang Anda lihat bisa berubah, dan game yang dirilis bisa sama sekali berbeda.',
    comingSoon: 'Segera hadir',
    tagline: 'Petualangan idle menjelajahi bahasa sungguhan.',
    titles: {
      home: 'Yawelo Idle',
      roadmap: 'Peta jalan',
      // docs/translations/2026-11-22-support-id.md (#860): Google read-back
      // "Help" and "Your support ticket".
      support: 'Bantuan',
      supportTicket: 'Tiket bantuan Anda',
    },
    // Google read-back 2026-11-08: "This page is available in English only."
    englishOnlyNote: 'Halaman ini hanya tersedia dalam bahasa Inggris.',
    notFoundTitle: 'Halaman tidak ditemukan',
    notFoundBody: 'Tidak ada halaman di alamat ini.',
    homeLink: 'Kembali ke beranda',
    // Google read-back 2026-11-29: "Follow the developments"
    // (docs/translations/2026-11-29-roadmap-link-id.md).
    roadmapLink: 'Ikuti perkembangannya',
    // The page's own text is Indonesian, each line read back by Google
    // Cloud Translation (docs/translations/2026-11-24-roadmap-words-id.md and
    // docs/translations/2026-11-14-roadmap-id.md, #830). No ticket-titles
    // note: the map shows none, and its own note says island names stay
    // English.
    voyage: {
      ...VOYAGE_PLACEHOLDER,
      intro:
        'Peta ini menunjukkan sejauh mana Yawelo Idle telah berjalan menuju peluncuran. Setiap pulau adalah satu tahap pembuatan game. Ketuk atau klik sebuah pulau untuk melihat apa yang dibawanya.',
      launch:
        'Peluncuran adalah hari ketika Yawelo Idle dibuka untuk semua orang, gratis dimainkan di peramban Anda.',
      howToRead:
        'Bilah ini menunjukkan berapa banyak pekerjaan yang direncanakan sudah selesai. Pekerjaan baru ditambahkan seiring game berkembang, jadi bilahnya bisa mundur maupun maju.',
      englishNote: null,
    },
    // Each line read back by Google Cloud Translation
    // (docs/translations/2026-11-22-support-id.md, #860).
    support: {
      intro:
        'Ajukan pertanyaan atau laporkan masalah tentang Yawelo Idle. Anda dapat menambahkan foto atau video. Balasan dikirim lewat email, beserta tautan kembali ke tiket Anda.',
      failed:
        'Formulir bantuan tidak dapat dimuat. Periksa koneksi Anda, lalu muat ulang halaman ini.',
      ticketIntro:
        'Baca balasan dan tanggapi di sini. Jaga kerahasiaan tautan dari email Anda: siapa pun yang memilikinya dapat membuka tiket ini.',
    },
  },
};

/** One legal page's text in one language. */
export interface LegalText {
  title: string;
  soon: string;
  /** Says, in this text's own language, which text governs for whom (#928 AC2). */
  governs: string;
  /** How the sync server counts requests to stop abuse (#164 AC2). */
  requestCounts: string;
  /** The opening line: who the controller is and where requests go (#423). */
  intro: string;
  /**
   * The words naming the support form, the only route for requests (no page
   * shows an email address, global rule 2026-11-23); the page links them
   * wherever a line holds them.
   */
  supportLink: string;
  sections: readonly LegalSection[];
}

/** One heading of a legal page and the paragraphs under it (#423). */
export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

/**
 * The legal pages' text, written in English and Indonesian alone (Shyden,
 * 2026-11-08, global rule; #928). It sits outside `COPY`, so no general copy
 * holds legal text. Each Indonesian line is written from the approved English,
 * read back by Google Cloud Translation (tables on #928 and #164); Shyden
 * does not read Indonesian, so nothing waits for his reading (global rule,
 * 2026-11-17).
 */
export const LEGAL: Record<LegalLocale, Record<LegalPage, LegalText>> = {
  en: {
    privacy: {
      title: COPY_EN.privacy.title.text,
      soon: 'The privacy notice will be published here before the launch list opens.',
      governs:
        'For residents of Indonesia, the Indonesian text of this page governs. For everyone else, the English text governs.',
      // Approved by Shyden 2026-11-19 (#164 AC2).
      requestCounts:
        "To stop abuse, the game's server counts requests. Requests made without a device code are counted under a scrambled code made from the network part of the internet address, never the address itself, and each count is deleted the next time the server is used after its time window ends.",
      // The notice below: approved by Shyden 2026-12-06 (#423).
      supportLink: 'support form',
      intro:
        'The controller is Shyden Labs, in Indonesia. Questions and requests go through the support form.',
      sections: [
        {
          heading: 'What is collected',
          paragraphs: [
            'When you join the launch list: your email address, the site language you used, the course you are interested in if you pick one, and your confirmations that you agree to the emails and are 18 or older.',
          ],
        },
        {
          heading: 'Why it may be held',
          paragraphs: [
            'Your consent. The list is used only to send one email when Yawelo Idle launches and at most one milestone update a month.',
          ],
        },
        {
          heading: 'How to withdraw your consent',
          paragraphs: [
            'Use the unsubscribe link in any email, or send a request through the support form. Your address is removed within 72 hours. You can also ask to see, correct or delete your details the same way.',
          ],
        },
        {
          heading: 'How long it is kept',
          paragraphs: [
            'Your address is kept until you unsubscribe, or until 30 days after Yawelo Idle launches, when the whole list is deleted.',
          ],
        },
        {
          heading: 'Who holds the list',
          paragraphs: [
            "The list is held by Buttondown, LLC, which processes it only on Shyden Labs' instructions. It is stored in the United States (Amazon Web Services, Oregon), under the European Commission's standard contractual clauses in Buttondown's data processing agreement. Email opens and clicks are not tracked.",
          ],
        },
        {
          heading: 'What the servers log',
          paragraphs: [
            "The site runs on Cloudflare. To deliver pages and protect the site from attack, Cloudflare processes each visitor's internet address and request details as a processor for Shyden Labs. The site keeps no logs of its own.",
            // Approved by Shyden 2026-11-19 (#164 AC2).
            "To stop abuse, the game's server counts requests. Requests made without a device code are counted under a scrambled code made from the network part of the internet address, never the address itself, and each count is deleted the next time the server is used after its time window ends.",
          ],
        },
        {
          heading: 'Cookies and analytics',
          paragraphs: [
            "This site sets no cookies. The only thing it loads from another website is Cloudflare Web Analytics' counting script, which counts visits: the page, the referring site, the country, and the device, browser and operating system. It uses no cookies or local storage and does not fingerprint you.",
          ],
        },
      ],
    },
  },
  id: {
    privacy: {
      // Google read-back 2026-11-08: "Privacy"
      title: 'Privasi',
      // Google read-back 2026-11-08: "A privacy notice will be published here before the launch listing opens."
      soon: 'Pemberitahuan privasi akan diterbitkan di sini sebelum daftar peluncuran dibuka.',
      // Google read-back 2026-11-08: "For Indonesian residents, the Indonesian text on this page applies. For everyone else, the English text applies."
      governs:
        'Bagi penduduk Indonesia, yang berlaku adalah teks halaman ini dalam bahasa Indonesia. Bagi semua orang lainnya, yang berlaku adalah teks dalam bahasa Inggris.',
      // Google read-back 2026-11-19: "To prevent abuse, this game server counts requests. Requests without a device code are counted using a pseudonym generated from the network portion of the internet address, never the address itself, and each count is cleared when the server is used again after its count period has expired."
      requestCounts:
        'Untuk mencegah penyalahgunaan, server permainan ini menghitung permintaan. Permintaan tanpa kode perangkat dihitung dengan kode samaran yang dibuat dari bagian jaringan alamat internet, tidak pernah dari alamat itu sendiri, dan setiap hitungan dihapus saat server digunakan lagi setelah periode hitungannya berakhir.',
      // Google read-back 2026-12-06: "help form" (the support page's own word, COPY.id.support)
      supportLink: 'formulir bantuan',
      // Google read-back 2026-12-06: "The data controller is Shyden Labs, based in Indonesia. Questions and requests are submitted via the support form."
      intro:
        'Pengendali data adalah Shyden Labs, di Indonesia. Pertanyaan dan permintaan disampaikan melalui formulir bantuan.',
      sections: [
        {
          // Google read-back 2026-12-06: "What is collected"
          heading: 'Apa yang dikumpulkan',
          paragraphs: [
            // Google read-back 2026-12-06: "When you join the launch list: your email address, the site language you use, the courses you are interested in if you choose, and your confirmation that you consent to the emails and are 18 years of age or older."
            'Saat Anda bergabung dengan daftar peluncuran: alamat email Anda, bahasa situs yang Anda gunakan, kursus yang Anda minati jika Anda memilihnya, serta konfirmasi Anda bahwa Anda menyetujui email tersebut dan berusia 18 tahun atau lebih.',
          ],
        },
        {
          // Google read-back 2026-12-06: "Why this data can be stored"
          heading: 'Mengapa data ini dapat disimpan',
          paragraphs: [
            // Google read-back 2026-12-06: "Your consent. This list is only used to send one email when Yawelo Idle launches and a maximum of one progress update per month."
            'Persetujuan Anda. Daftar ini hanya digunakan untuk mengirim satu email saat Yawelo Idle diluncurkan dan paling banyak satu kabar perkembangan setiap bulan.',
          ],
        },
        {
          // Google read-back 2026-12-06: "How to withdraw your consent"
          heading: 'Cara menarik persetujuan Anda',
          paragraphs: [
            // Google read-back 2026-12-06: "Use the unsubscribe link in any email, or submit a request through the support form. Your address will be deleted within 72 hours. You can also request to view, correct, or delete your data in the same way."
            'Gunakan tautan berhenti berlangganan di email mana pun, atau kirim permintaan melalui formulir bantuan. Alamat Anda dihapus dalam 72 jam. Anda juga dapat meminta untuk melihat, memperbaiki, atau menghapus data Anda dengan cara yang sama.',
          ],
        },
        {
          // Google read-back 2026-12-06: "How long is data stored?"
          heading: 'Berapa lama data disimpan',
          paragraphs: [
            // Google read-back 2026-12-06: "Your address is stored until you unsubscribe, or until 30 days after Yawelo Idle launches, when the entire list is deleted."
            'Alamat Anda disimpan sampai Anda berhenti berlangganan, atau sampai 30 hari setelah Yawelo Idle diluncurkan, saat seluruh daftar dihapus.',
          ],
        },
        {
          // Google read-back 2026-12-06: "Who keeps this list"
          heading: 'Siapa yang menyimpan daftar ini',
          paragraphs: [
            // Google read-back 2026-12-06: "This list is stored by Buttondown, LLC, which processes it solely on the instructions of Shyden Labs. This list is stored in the United States (Amazon Web Services, Oregon), in accordance with the European Commission's standard contractual clauses in Buttondown's data processing agreement. Email opens and link clicks are not tracked."
            'Daftar ini disimpan oleh Buttondown, LLC, yang memprosesnya hanya atas instruksi Shyden Labs. Daftar ini disimpan di Amerika Serikat (Amazon Web Services, Oregon), berdasarkan klausul kontrak standar Komisi Eropa dalam perjanjian pemrosesan data Buttondown. Email yang dibuka dan tautan yang diklik tidak dilacak.',
          ],
        },
        {
          // Google read-back 2026-12-06: "What the server logs"
          heading: 'Apa yang dicatat oleh server',
          paragraphs: [
            // Google read-back 2026-12-06: "This site is powered by Cloudflare. To serve pages and protect the site from attacks, Cloudflare processes each visitor's internet address and request details as a data processor for Shyden Labs. This site does not keep any logs of its own."
            'Situs ini berjalan di Cloudflare. Untuk menayangkan halaman dan melindungi situs dari serangan, Cloudflare memproses alamat internet dan rincian permintaan setiap pengunjung sebagai pemroses data untuk Shyden Labs. Situs ini tidak menyimpan catatan sendiri.',
            // Google read-back 2026-11-19: "To prevent abuse, this game server counts requests. Requests without a device code are counted using a pseudonym generated from the network portion of the internet address, never the address itself, and each count is cleared when the server is used again after its count period has expired."
            'Untuk mencegah penyalahgunaan, server permainan ini menghitung permintaan. Permintaan tanpa kode perangkat dihitung dengan kode samaran yang dibuat dari bagian jaringan alamat internet, tidak pernah dari alamat itu sendiri, dan setiap hitungan dihapus saat server digunakan lagi setelah periode hitungannya berakhir.',
          ],
        },
        {
          // Google read-back 2026-12-06: "Cookies and analytics"
          heading: 'Cookie dan analitik',
          paragraphs: [
            // Google read-back 2026-12-06: "This site does not set cookies. The only thing loaded from another website is the Cloudflare Web Analytics counter script, which counts visits: pages, referring sites, countries, as well as device, browser, and operating system. This script does not use cookies or local storage and does not fingerprint you."
            'Situs ini tidak memasang cookie. Satu-satunya yang dimuat dari situs web lain adalah skrip penghitung Cloudflare Web Analytics, yang menghitung kunjungan: halaman, situs perujuk, negara, serta perangkat, peramban, dan sistem operasi. Skrip ini tidak menggunakan cookie atau penyimpanan lokal dan tidak melakukan sidik jari (fingerprinting) terhadap Anda.',
          ],
        },
      ],
    },
  },
};
