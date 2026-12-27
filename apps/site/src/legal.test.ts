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
  it('keeps the English text', () => {
    expect(LEGAL.en.privacy).toMatchObject({
      title: 'Privacy',
      governs:
        'For residents of Indonesia, the Indonesian text of this page governs. For everyone else, the English text governs.',
    });
  });

  it('keeps the Indonesian text', () => {
    expect(LEGAL.id.privacy).toMatchObject({
      title: 'Privasi',
      governs:
        'Bagi penduduk Indonesia, yang berlaku adalah teks halaman ini dalam bahasa Indonesia. Bagi semua orang lainnya, yang berlaku adalah teks dalam bahasa Inggris.',
    });
  });

  it.each(LEGAL_LOCALES)(
    'the %s privacy text is the notice alone: no placeholder line, the request counts inside its sections (#423)',
    (locale) => {
      expect(Object.keys(LEGAL[locale].privacy)).toEqual([
        'title',
        'governs',
        'supportLink',
        'intro',
        'sections',
      ]);
    },
  );

  it.each(LEGAL_LOCALES)(
    'the %s privacy notice has the eight approved sections, each with its text (#423, #1343)',
    (locale) => {
      const { sections } = LEGAL[locale].privacy;
      expect(sections.map((s) => s.paragraphs.length)).toEqual([
        1, 1, 1, 1, 1, 2, 1, 2,
      ]);
      expect(
        sections.flatMap((s) => [s.heading, ...s.paragraphs]).includes(''),
      ).toBe(false);
    },
  );

  it.each(LEGAL_LOCALES)(
    'the %s notice names the support form in its opening line, in how to withdraw and in support requests (#423, #1343)',
    (locale) => {
      const { intro, sections, supportLink } = LEGAL[locale].privacy;
      const lines = [intro, ...sections.flatMap((s) => s.paragraphs)];
      const times = (line: string) => line.split(supportLink).length - 1;
      expect(lines.map(times)).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    },
  );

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

/**
 * The support-requests section (#1343, for ShyDesk's shyden-labs/shydesk#191
 * AC3): approved by Shyden 2026-12-27 ("Approve as drafted"), ending with the
 * line he approved for ShyDesk on 2026-12-26 and naming what the bare record
 * holds. The Indonesian is read back by Google in
 * docs/translations/2026-12-27-support-requests-id.md.
 */
const SUPPORT_REQUESTS = {
  en: {
    heading: 'Support requests',
    paragraphs: [
      "A request sent through the support form holds your email address, the subject, the category, any other details the form asks for, your messages, and any photos or videos you attach. It is handled by ShyDesk, Shyden Labs' support system, and stored with Cloudflare in its Asia-Pacific region. Replies are sent through Sparked Host's mail server. Cloudflare keeps its own logs of the form's requests (internet address, browser and approximate location) for 3 days, and the counts that stop spam are deleted after an hour.",
      "Messages and your email address are kept for 365 days after the request is closed, and photos and videos for 30 days. They may be kept longer when the law requires it. After that, only a record without the text stays: the request's number, product, type, status and dates, kept where a report, a decision, an appeal or a legal duty depends on it.",
    ],
  },
  id: {
    heading: 'Permintaan bantuan',
    paragraphs: [
      'Permintaan yang dikirim melalui formulir bantuan memuat alamat email Anda, subjek, kategori, rincian lain yang diminta formulir, pesan Anda, serta foto atau video yang Anda lampirkan. Permintaan ini ditangani oleh ShyDesk, sistem bantuan Shyden Labs, dan disimpan di Cloudflare di wilayah Asia-Pasifiknya. Balasan dikirim melalui server email Sparked Host. Cloudflare menyimpan lognya sendiri atas permintaan ke formulir (alamat internet, peramban, dan perkiraan lokasi) selama 3 hari, dan hitungan yang mencegah spam dihapus setelah satu jam.',
      'Pesan dan alamat email Anda disimpan selama 365 hari setelah permintaan ditutup, sedangkan foto dan video selama 30 hari. Semuanya dapat disimpan lebih lama jika diwajibkan oleh hukum. Setelah itu, yang tetap tersimpan hanya catatan yang tidak memuat teks permintaan: nomor permintaan, produk, jenis, status, dan tanggal, yang disimpan jika masih diperlukan untuk suatu laporan, keputusan, banding, atau kewajiban hukum.',
    ],
  },
} as const;

describe.each(LEGAL_LOCALES)(
  'the %s privacy text’s support-requests section (#1343)',
  (locale) => {
    it('ends the notice, word for word', () => {
      expect(LEGAL[locale].privacy.sections.at(-1)).toEqual(
        SUPPORT_REQUESTS[locale],
      );
    });

    it('names the support form, so the page links it', () => {
      expect(
        SUPPORT_REQUESTS[locale].paragraphs[0].includes(
          LEGAL[locale].privacy.supportLink,
        ),
      ).toBe(true);
    });
  },
);
