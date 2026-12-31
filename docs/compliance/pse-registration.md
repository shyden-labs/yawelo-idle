# PSE Lingkup Privat registration

**Written:** 2026-12-30, for yawelo-idle#929 (AC1, AC2's step list, AC3). **This is research, not legal advice.** It builds on section (a) of `docs/compliance/data-protection-law.md` (#635), which already quotes Permenkominfo 5/2020 Art. 2 and the 2021 amendment's Art. 47. Anything not confirmed at a primary source is marked **NOT VERIFIED**.

## Sources read (2026-12-30, text layer of each gazette PDF, extracted with pypdf)

| Text                                                                               | PDF                                                                           | SHA-256 of the PDF                                                 |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Permenkominfo 5/2020, PSE Lingkup Privat (Berita Negara 2020 No. 1376)             | https://peraturan.bpk.go.id/Download/197017/Nomor%205%20Tahun%202020.pdf      | `05c3703a288dd72c58f2b85c27a08da06f7a99631fb5c5a4eca40e5db76da002` |
| PP 5/2021, risk-based business licensing through OSS (Lembaran Negara 2021 No. 15) | https://peraturan.bpk.go.id/Download/197880/PP%20Nomor%205%20Tahun%202021.pdf | `687a2119c9bb570bef687faca05d5c4f12397c7e64a5b72e9b23205106e798d5` |
| UU 25/2007, investment                                                             | https://peraturan.bpk.go.id/Download/29494/UU%20Nomor%2025%20Tahun%202007.pdf | `8bf290f398e60852dc169af92dc0e4fa19ce5a2bd8643b792e137458a58c7a33` |

Komdigi's own FAQ (https://pse.komdigi.go.id/pertanyaan-umum) is drawn by script and returned no text to a plain fetch, so nothing here is quoted from it.

## AC1: the obligation

**Registration is required, before players use the game.** Quoted in #635's note: Art. 2(1) "Setiap PSE Lingkup Privat wajib melakukan pendaftaran", Art. 2(2)(b)(5) covers systems providing "permainan", and Art. 2(3) requires it "sebelum Sistem Elektronik mulai digunakan oleh Pengguna Sistem Elektronik". Art. 1(6) defines the operator as "penyelenggaraan Sistem Elektronik oleh orang, badan usaha, dan masyarakat", so an individual operator is covered too.

**The route is OSS.** Art. 3(2): "Pengajuan permohonan pendaftaran PSE Lingkup Privat ... dilakukan melalui OSS, kecuali yang ditentukan lain oleh ketentuan peraturan perundang-undangan." Art. 1 defines OSS as licensing issued "kepada pelaku usaha", so the applicant needs an OSS account and a Nomor Induk Berusaha (NIB).

**An individual can be a business actor in OSS** (the question #635 left NOT VERIFIED). PP 5/2021 Art. 1(11): "Pelaku Usaha adalah orang perseorangan atau badan usaha yang melakukan usaha dan/atau kegiatan pada bidang tertentu." Art. 174: "Permohonan hak akses melalui Sistem OSS dilakukan oleh Pelaku Usaha: a. orang perseorangan dengan mengisi data nomor induk kependudukan". For an individual the profile data "merupakan nomor induk kependudukan yang terintegrasi dengan sistem kementerian yang menyelenggarakan urusan pemerintahan dalam negeri", and an individual without a tax number "dapat mengajukan permohonan nomor pokok wajib pajak melalui Sistem OSS". Art. 177(1): the NIB holds "a. profil; b. permodalan usaha; c. nomor pokok wajib pajak; d. KBLI; dan e. lokasi usaha."

**But that individual route is for domestic investment only.** UU 25/2007 Art. 5(1): "Penanaman modal dalam negeri dapat dilakukan dalam bentuk ... usaha perseorangan". Art. 5(2): "Penanaman modal asing wajib dalam bentuk perseroan terbatas berdasarkan hukum Indonesia dan berkedudukan di dalam wilayah negara Republik Indonesia, kecuali ditentukan lain oleh undang-undang." Art. 1(6): "Penanam modal asing adalah perseorangan warga negara asing, badan usaha asing, dan/atau pemerintah asing". So which route applies turns on the operator's citizenship, a fact this note does not record:

| The operator is       | Route to an NIB                                                                       |
| --------------------- | ------------------------------------------------------------------------------------- |
| An Indonesian citizen | An individual (usaha perseorangan) NIB in OSS with the NIK, then the PSE application. |
| A foreign national    | A PT PMA (a limited company under Indonesian law), whose NIB then applies.            |

Whether a later law (the Cipta Kerja amendments to UU 25/2007) changed Art. 5 is **NOT VERIFIED**: only the 2007 text was read. A PT PMA's capital and setup costs are not researched here: it would be a paid step, Shyden's to approve.

**By when.** The amended Art. 47 (quoted in #635's note) sets the deadline for operators already running when risk-based licensing started. A new system registers before players use it (Art. 2(3)): before launch, and before any public beta that Indonesian players can reach (TEST is public).

**What the form asks** (Art. 3(3) and (4)): a general description of the system's operation, plus undertakings on information security, personal-data protection and system fitness testing. The description is: the system's name; its sector; the website URL; the DNS names and/or server IP addresses; the business model; a short description of its functions and business processes; the personal data processed; where the system and its data are managed, processed and stored; and a statement that the operator gives access to the system and data for supervision and law enforcement. ShyDesk's paste-ready text for its part of (c), (d), (g) and (h) is in the 2026-11-10 and 2026-11-11 comments on #929.

**Two duties that come with it**, to check at launch:

- Art. 9(2): "PSE Lingkup Privat wajib menyediakan petunjuk penggunaan layanan dalam bahasa Indonesia". The game and its help ship in Indonesian already (`id` locale).
- Art. 10(1): a "PSE Lingkup Privat User Generated Content" must have content governance and "menyediakan sarana pelaporan". Whether player-chosen leaderboard names make Yawelo Idle such an operator (Art. 1(7)) is **NOT VERIFIED**; the in-game reports (#52 to #54) and the name rules (M5) would meet both limbs if it does.

## AC2: the steps for Shyden

1. Confirm which row of the route table applies (a fact about Shyden, not written here).
2. Indonesian citizen: sign in at https://oss.go.id with the NIK, open an individual business, and get an NIB with the KBLI for the game (which KBLI code fits a free online game is **NOT VERIFIED**; it is chosen in OSS from the KBLI 2020 list). Foreign national: the PT PMA route, a paid step to approve first.
3. In OSS, open "Perizinan Berusaha Untuk Menunjang Kegiatan Usaha" (PB-UMKU) and apply for "Pendaftaran Penyelenggara Sistem Elektronik Lingkup Privat", filling in Art. 3(4)'s items (the menu name is from search results quoting Komdigi's portal: **NOT VERIFIED** on the portal itself). This repo's session drafts every answer for him to paste once the route is known.
4. Record the TDPSE (registration certificate) number on #929.

Steps 2 to 4 need the business this route creates; #635 (closed) settled the laws, and the registration itself is Shyden's.

## AC3: the launch gate

#254's checklist now names a recorded PSE registration (#929), and #254 is blocked by #929.
