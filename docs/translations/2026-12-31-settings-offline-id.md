# The Settings button's failed-download words, Indonesian (#1536)

What the game bar says when the Settings dialog's code cannot be downloaded, beside its button to try again (#1536 AC1 to AC3). The English follows the play screen's failure message (`play.packFailed`, 2026-12-30-pack-failed-id.md): say what happened, then what to do. Shyden approved the wording on the ticket on 2026-12-31. Claude drafted the Indonesian (the writer). Google Cloud Translation read it back into English (the independent reader, `scripts/google-read-back.ts`) on 2026-12-31T12:52:34Z, before it was committed. Google's own en→id is beside it. Try again reuses `play.tryAgain` ("Coba lagi"), recorded under #1510.

| Key                   | English                                                       | Indonesian (writer: Claude)                                        | Google read-back id→en                                          | Google's own en→id                                                 |
| --------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `settings.openFailed` | Settings could not open. Check your connection and try again. | Pengaturan tidak dapat dibuka. Periksa koneksi Anda dan coba lagi. | Settings cannot be opened. Check your connection and try again. | Pengaturan tidak dapat dibuka. Periksa koneksi Anda dan coba lagi. |

## Choices where the writer and Google differ

None: Google's own en→id gives the same words. The read-back's "cannot be opened" is the passive _dibuka_ read literally, and it means the same as "could not open".

## Label audit (texts of three words or fewer)

None: the one new text is two sentences.

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-31.

- _dibuka_: passive of _membuka_ (kbbi.web.id/buka, sense 1): "menjadikan tidak tertutup atau tidak bertutup (seperti menyingkap penutupnya, tudungnya, pagarnya)".
- _pengaturan_: as already shipped for `settings.open` (2026-12-28-settings-id.md).
- _periksa_ and _coba_: as quoted in 2026-12-30-pack-failed-id.md.
