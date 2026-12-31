# The unfolding screen's words, Indonesian (#130)

The first screen's currency names and tab names (#130 AC2, AC3). Shyden approved the English and Indonesian as drafted on 2026-12-29 (the /nonstop question round, 21:07 to 21:31 WIB, recorded on #130). The goal tab is named **Set Sail** / **Berlayar**, the words he approved; the branch had carried "Goal" / "Tujuan" before the approval and now follows it. The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader, `scripts/google-read-back.ts`) before it was committed; Google's own en→id is beside it.

| Key                  | English       | Indonesian (writer: Claude) | Google read-back id→en | Google's own en→id |
| -------------------- | ------------- | --------------------------- | ---------------------- | ------------------ |
| `play.understanding` | Understanding | Pemahaman                   | Understanding          | Memahami           |
| `play.insight`       | Insight       | Wawasan                     | Outlook                | Wawasan            |
| `tab.encounters`     | Encounters    | Pertemuan                   | Meeting                | Pertemuan          |
| `tab.words`          | Words         | Kata                        | Say                    | Kata-kata          |
| `tab.review`         | Review        | Ulangi                      | Repeat                 | Tinjauan           |
| `tab.upgrades`       | Upgrades      | Peningkatan                 | Improvement            | Peningkatan        |
| `tab.journeys`       | Journeys      | Perjalanan                  | Journey                | Perjalanan         |
| `tab.culture`        | Culture       | Budaya                      | Culture                | Budaya             |
| `tab.goal`           | Set Sail      | Berlayar                    | Sail                   | Berlayar           |

## Choices where the writer and Google differ

- **Pemahaman, not Memahami:** a currency is a thing the player holds, so the noun; Google's choice is the verb.
- **Kata, not Kata-kata:** Indonesian does not need the plural for a tab name, and the Settings dialog already says Kata for Words (2026-12-28-settings-id.md). Read alone, Google takes Kata as the verb "say"; beside the other tab names it is the noun.
- **Ulangi, not Tinjauan:** the tab is where the player goes over words again (spaced repetition), which is mengulangi; tinjauan is a review of a document or a case.

## Label audit (every text here is three words or fewer)

Each is one word, read as a currency or tab name beside the others. The read-backs that differ from the English (Outlook, Meeting, Say, Repeat, Sail) are each a sense of the same word, explained above or in its review block's label audit in `packages/ui/src/i18n/review.json`.

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-29.

- _pemahaman_ (kbbi.web.id/paham): "proses, cara, perbuatan memahami atau memahamkan".
- _wawasan_ (kbbi.web.id/wawas): "hasil mewawas; tinjauan; pandangan".
- _pertemuan_ (kbbi.web.id/temu): "perbuatan (hal dan sebagainya) bertemu; perjumpaan".
- _kata_ (kbbi.web.id/kata): "unsur bahasa yang diucapkan atau dituliskan yang merupakan perwujudan kesatuan perasaan dan pikiran …".
- _mengulangi_ (kbbi.web.id/ulang): "beberapa kali atau selalu mengulang; melakukan kembali hal yang dahulu"; _ulangi_ is its imperative, which has no separate entry.
- _peningkatan_ (kbbi.web.id/tingkat): "proses, cara, perbuatan meningkatkan (usaha, kegiatan, dan sebagainya)".
- _perjalanan_ (kbbi.web.id/jalan): "perihal (cara, gerakan, dan sebagainya) berjalan".
- _budaya_ (kbbi.web.id/budaya): "pikiran; akal budi".
- _berlayar_ (kbbi.web.id/layar): "memakai (menggunakan) layar".
