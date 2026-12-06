import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COPY, LEGAL } from './copy';
import { LEGAL_LOCALES, LEGAL_PAGES, LOCALES, type Locale } from './i18n';

/**
 * Legal pages exist in English and Indonesian only (Shyden, 2026-11-08,
 * global rule; #928). Their text lives in `LEGAL`, apart from every
 * language's general copy; no other language's legal text is written, and
 * a page file exists only in a legal language's folder.
 */
const folderOf = (locale: Locale): URL =>
  new URL(locale === 'en' ? './pages/' : `./pages/${locale}/`, import.meta.url);

const isLegalLocale = (locale: Locale): boolean =>
  (LEGAL_LOCALES as readonly Locale[]).includes(locale);

describe('legal pages exist in English and Indonesian only (#928)', () => {
  it.each(
    LOCALES.flatMap((locale) =>
      LEGAL_PAGES.map((page) => [locale, page] as const),
    ),
  )('pages for %s hold a %s page only in a legal language', (locale, page) => {
    expect(readdirSync(folderOf(locale)).includes(`${page}.astro`)).toBe(
      isLegalLocale(locale),
    );
  });

  it('writes legal text in English and Indonesian alone', () => {
    expect(Object.keys(LEGAL)).toEqual(['en', 'id']);
  });

  it.each(LOCALES)('%s copy has no title for a legal page', (locale) => {
    for (const page of LEGAL_PAGES)
      expect(Object.keys(COPY[locale].titles)).not.toContain(page);
  });

  it.each(LOCALES)('%s copy holds no legal text', (locale) => {
    expect(Object.keys(COPY[locale])).not.toContain('privacySoon');
  });
});

describe('the privacy page’s text (#928)', () => {
  // Shyden approved the English 2026-12-06 (#423); the request-count line
  // 2026-11-19 (#164 AC2). The Indonesian is read back in
  // docs/translations/2026-12-06-privacy-notice-id.md.
  it('keeps the English text', () => {
    expect(LEGAL.en.privacy).toEqual({
      title: 'Privacy',
      governs:
        'For residents of Indonesia, the Indonesian text of this page governs. For everyone else, the English text governs.',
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
    });
  });

  it('keeps the Indonesian text', () => {
    expect(LEGAL.id.privacy).toEqual({
      title: 'Privasi',
      governs:
        'Bagi penduduk Indonesia, yang berlaku adalah teks halaman ini dalam bahasa Indonesia. Bagi semua orang lainnya, yang berlaku adalah teks dalam bahasa Inggris.',
      supportLink: 'formulir bantuan',
      intro:
        'Pengendali data adalah Shyden Labs, di Indonesia. Pertanyaan dan permintaan disampaikan melalui formulir bantuan.',
      sections: [
        {
          heading: 'Apa yang dikumpulkan',
          paragraphs: [
            'Saat Anda bergabung dengan daftar peluncuran: alamat email Anda, bahasa situs yang Anda gunakan, kursus yang Anda minati jika Anda memilihnya, serta konfirmasi Anda bahwa Anda menyetujui email tersebut dan berusia 18 tahun atau lebih.',
          ],
        },
        {
          heading: 'Mengapa data ini dapat disimpan',
          paragraphs: [
            'Persetujuan Anda. Daftar ini hanya digunakan untuk mengirim satu email saat Yawelo Idle diluncurkan dan paling banyak satu kabar perkembangan setiap bulan.',
          ],
        },
        {
          heading: 'Cara menarik persetujuan Anda',
          paragraphs: [
            'Gunakan tautan berhenti berlangganan di email mana pun, atau kirim permintaan melalui formulir bantuan. Alamat Anda dihapus dalam 72 jam. Anda juga dapat meminta untuk melihat, memperbaiki, atau menghapus data Anda dengan cara yang sama.',
          ],
        },
        {
          heading: 'Berapa lama data disimpan',
          paragraphs: [
            'Alamat Anda disimpan sampai Anda berhenti berlangganan, atau sampai 30 hari setelah Yawelo Idle diluncurkan, saat seluruh daftar dihapus.',
          ],
        },
        {
          heading: 'Siapa yang menyimpan daftar ini',
          paragraphs: [
            'Daftar ini disimpan oleh Buttondown, LLC, yang memprosesnya hanya atas instruksi Shyden Labs. Daftar ini disimpan di Amerika Serikat (Amazon Web Services, Oregon), berdasarkan klausul kontrak standar Komisi Eropa dalam perjanjian pemrosesan data Buttondown. Email yang dibuka dan tautan yang diklik tidak dilacak.',
          ],
        },
        {
          heading: 'Apa yang dicatat oleh server',
          paragraphs: [
            'Situs ini berjalan di Cloudflare. Untuk menayangkan halaman dan melindungi situs dari serangan, Cloudflare memproses alamat internet dan rincian permintaan setiap pengunjung sebagai pemroses data untuk Shyden Labs. Situs ini tidak menyimpan catatan sendiri.',
            'Untuk mencegah penyalahgunaan, server permainan ini menghitung permintaan. Permintaan tanpa kode perangkat dihitung dengan kode samaran yang dibuat dari bagian jaringan alamat internet, tidak pernah dari alamat itu sendiri, dan setiap hitungan dihapus saat server digunakan lagi setelah periode hitungannya berakhir.',
          ],
        },
        {
          heading: 'Cookie dan analitik',
          paragraphs: [
            'Situs ini tidak memasang cookie. Satu-satunya yang dimuat dari situs web lain adalah skrip penghitung Cloudflare Web Analytics, yang menghitung kunjungan: halaman, situs perujuk, negara, serta perangkat, peramban, dan sistem operasi. Skrip ini tidak menggunakan cookie atau penyimpanan lokal dan tidak melakukan sidik jari (fingerprinting) terhadap Anda.',
          ],
        },
      ],
    });
  });

  it.each(LEGAL_LOCALES)(
    'names the %s support form once in the opening line, the only route for requests',
    (locale) => {
      const { intro, supportLink } = LEGAL[locale].privacy;
      expect(intro.split(supportLink)).toHaveLength(2);
    },
  );

  it.each(LEGAL_LOCALES)('%s text shows no email address', (locale) => {
    expect(JSON.stringify(LEGAL[locale].privacy)).not.toMatch(/@|mailto:/);
  });

  it.each([
    ['en', 'This page is available in English only.'],
    ['id', 'Halaman ini hanya tersedia dalam bahasa Inggris.'],
  ] as const)(
    'keeps the %s note a legal page carries for a language without its text',
    (locale, note) => {
      expect(COPY[locale].englishOnlyNote).toBe(note);
    },
  );
});
