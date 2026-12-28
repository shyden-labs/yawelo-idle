# Settings, slice 1, Indonesian (#144)

The Settings dialog's first slice (#144): number notation (#129) and the break reminder switch (#1415 AC4). Shyden approved the English as drafted on 2026-12-28 (the /nonstop question round). The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader, `scripts/google-read-back.ts`) before it was committed.

| Key                            | English                                       | Indonesian (writer: Claude)                            | Google read-back id→en                                  | Google's own en→id                                    |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------- | ----------------------------------------------------- |
| `settings.open`                | Settings                                      | Pengaturan                                             | Arrangement (alone); Settings in context                | Pengaturan                                            |
| `settings.title`               | Settings                                      | Pengaturan                                             | Arrangement (alone); Settings in context                | Pengaturan                                            |
| `settings.close`               | Done                                          | Selesai                                                | Finished (alone); Done in context                       | Selesai                                               |
| `settings.notation`            | Big numbers                                   | Angka besar                                            | Big numbers                                             | Angka besar                                           |
| `settings.notationHelp`        | How large numbers are written.                | Cara penulisan angka yang besar.                       | How to write large numbers.                             | Cara penulisan angka besar.                           |
| `settings.notation.words`      | Words (1.2 million)                           | Kata (1,2 juta)                                        | Words (1.2 million)                                     | Kata (1,2 juta)                                       |
| `settings.notation.short`      | Short (1.2M)                                  | Singkat (1,2 jt)                                       | Short (1.2 million)                                     | Film pendek (1,2 juta)                                |
| `settings.notation.scientific` | Scientific (1.2e6)                            | Ilmiah (1,2e6)                                         | Scientific (1,2e6)                                      | Ilmiah (1.2e6)                                        |
| `settings.breakReminder`       | Break reminder                                | Pengingat istirahat                                    | Break reminder                                          | Pengingat istirahat                                   |
| `settings.breakReminderHelp`   | After an hour of play, suggest a short break. | Setelah satu jam bermain, sarankan istirahat sebentar. | After an hour of playing, suggest taking a short break. | Setelah satu jam bermain, sarankan istirahat sejenak. |

## Choices

- **The examples are what the game prints.** In Indonesian the number formatter writes a decimal comma and the abbreviation _jt_ (`packages/ui/test/format-num.test.ts`: "1,23 juta", "1,23 jt", "1,23e6"), so each label shows the form the player will see, not the English form.
- **Singkat, not pendek.** Google's own rendering of "Short (1.2M)" was _Film pendek_ ("short film"), reading "Short" as a noun. _Singkat_ is the adjective for something cut short, and it reads back as "Short".
- **Cara penulisan angka yang besar.** Google's own rendering drops _yang_; both read back as how large numbers are written. _Yang_ keeps "besar" attached to the numbers rather than to the writing.
- **sebentar, not sejenak**, as in the break reminder itself (docs/translations/2026-12-27-break-reminder-id.md).
- **Anda is not needed.** No line here addresses the player directly; the register matches the catalogue's other labels.

## Label audit (three words or fewer)

Read back inside the sentences the screen implies, since a single word is ambiguous out of place:

- "Buka Pengaturan untuk mengubah cara angka besar ditulis." → "Go to Settings to change how capital numbers are written."
- "Ketuk Selesai untuk menutup Pengaturan." → "Tap Done to close Settings."
- "Tombol Pengaturan ada di pojok atas layar." → "The Settings button is in the top corner of the screen."

`settings.open` and `settings.title` are the button and the dialog it opens: the same word on both, as the English has. `settings.close` is the dialog's one button. `settings.notation`, the three notation labels and `settings.breakReminder` read back as their English on their own and in Google's own rendering.

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-28.

- _pengaturan_ (kbbi.web.id/atur): "proses, cara, perbuatan mengatur".
- _selesai_ (kbbi.web.id/selesai): "sudah jadi (tentang sesuatu yang dibuat); habis dikerjakan".
- _angka_ (kbbi.web.id/angka): "tanda atau lambang sebagai pengganti bilangan; nomor".
- _penulisan_ (kbbi.web.id/tulis): "proses, cara, perbuatan menulis atau menuliskan".
- _kata_ (kbbi.web.id/kata): "unsur bahasa yang diucapkan atau dituliskan yang merupakan perwujudan kesatuan perasaan dan pikiran" (first part of the sense).
- _singkat_ (kbbi.web.id/singkat): "pendek (tentang umur, waktu, dan sebagainya)".
- _ilmiah_ (kbbi.web.id/ilmiah): "bersifat ilmu; secara ilmu pengetahuan; memenuhi syarat (kaidah) ilmu pengetahuan".
- _ingat_ (kbbi.web.id/ingat): "berada dalam pikiran; tidak lupa". The page has no sub-entry for _pengingat_; it is the _peng-_ noun of _ingat_ ("what makes one remember"), and Google gives _Pengingat istirahat_ for "Break reminder" and reads it back the same.
- _menyarankan_ (kbbi.web.id/saran): "memberikan saran (anjuran dan sebagainya); menganjurkan".
- _istirahat_ and _sebentar_: as in docs/translations/2026-12-27-break-reminder-id.md.
