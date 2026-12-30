# The play screen's failed-download words, Indonesian (#1510)

What the play screen says when the course cannot be downloaded, and its button to try again (#1510 AC1 to AC3). The English follows the support form's own failure message (`support.failed`, 2026-12-27-support-requests-id.md): say what happened, then what to do. The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader, `scripts/google-read-back.ts`) on 2026-12-29T18:13:53Z, before it was committed; Google's own en→id is beside it. Shyden's approval of the wording is #1510 AC4, asked in the next question round.

| Key               | English                                                         | Indonesian (writer: Claude)                                    | Google read-back id→en                                                      | Google's own en→id                                             |
| ----------------- | --------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `play.packFailed` | The course could not load. Check your connection and try again. | Kursus tidak dapat dimuat. Periksa koneksi Anda dan coba lagi. | The course could not be loaded. Please check your connection and try again. | Kursus tidak dapat dimuat. Periksa koneksi Anda dan coba lagi. |
| `play.tryAgain`   | Try again                                                       | Coba lagi                                                      | Try again                                                                   | Coba lagi                                                      |

## Choices where the writer and Google differ

None: Google's own en→id is the same words for both keys. The read-back adds "Please", which is the softening sense of _coba_ (below), not a change of meaning.

## Label audit (texts of three words or fewer)

- `play.tryAgain`, two words: a button label, read back exactly as "Try again".

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-30; the official site did not resolve.

- _periksa_ (kbbi.web.id/periksa): "lihat dengan teliti".
- _coba_ (kbbi.web.id/coba), verb: "silakan; sudilah; tolong (untuk menghaluskan suruhan atau ajakan)".
- _dimuat_: passive of _memuat_ (kbbi.web.id/muat: "mengisikan"), as already used in `save.restored` and `support.failed`.
