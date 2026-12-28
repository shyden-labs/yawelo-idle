# Break reminder, Indonesian (#1415)

The break reminder (#1415 AC3; Komdigi AD01) tells the player after an hour in front that a break might feel good, with one button to carry on. Shyden approved the English on 2026-12-27 (the /nonstop question round). The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader, `scripts/google-read-back.ts`) before it was committed.

| Key                 | English                                                         | Indonesian (writer: Claude)                                                         | Google read-back id→en                                        | Google's own en→id                                                                      |
| ------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `break.message`     | You've been playing for an hour. A short break might feel good. | Anda sudah bermain selama satu jam. Istirahat sebentar mungkin terasa menyenangkan. | You've been playing for an hour. A short break might be nice. | Anda sudah bermain selama satu jam. Istirahat sejenak mungkin akan terasa menyenangkan. |
| `break.keepPlaying` | Keep playing                                                    | Lanjutkan bermain                                                                   | Continue playing                                              | Teruslah bermain                                                                        |

## Choices

- **Anda, not kamu.** The game's other strings address the player as _Anda_ ("Data simpanan terakhir Anda rusak"), so the reminder keeps the same register. Google's own rendering also chose _Anda_.
- **sebentar, not sejenak.** Both mean a short while; _sebentar_ is the plainer word and reads back as "a short break". Google's own rendering chose _sejenak_; the two readings agree on the meaning.
- **Lanjutkan bermain, not Teruslah bermain.** Both read back as carrying on with the game. _Lanjutkan_ is the imperative of _melanjutkan_ ("meneruskan"), the usual word on a button that carries on; _teruslah_ adds an urging _-lah_ that the English "Keep playing" does not have.

## Label audit (three words or fewer)

`break.keepPlaying` is two words. It is a button on the reminder itself, read in place next to the message; its read-back "Continue playing" names the same action as "Keep playing", and no other button in the game uses the same words.

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-27.

- _beristirahat_ (kbbi.web.id/istirahat): "berhenti sebentar untuk melepaskan lelah".
- _sebentar_ (kbbi.web.id/sebentar): "singkat; sesaat; tidak lama".
- _menyenangkan_ (kbbi.web.id/senang): "menjadikan senang; membuat bersuka hati".
- _melanjutkan_ (kbbi.web.id/lanjut): "meneruskan (tentang perkataan, perundingan, cerita, dan sebagainya); menyambung".
- _bermain_ (kbbi.web.id/main): "melakukan sesuatu untuk bersenang-senang" (as in docs/translations/2026-12-26-start-screen-id.md).
