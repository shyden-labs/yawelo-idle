# First-launch screen, Indonesian (#127)

The first-launch screen (#127 AC1) asks which course the player wants and the game's language. The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader) before it was committed; Google's own English-to-Indonesian translation is shown beside it as a second, independent rendering. Run 2026-12-26 at 20:35 WIB with the shared key (`scripts/google-read-back.ts`), counted in the shared ledger. Status: `claude-checked` (D18).

| Key                     | English                    | Indonesian (writer: Claude)   | Google read-back id→en     | Google's own en→id            |
| ----------------------- | -------------------------- | ----------------------------- | -------------------------- | ----------------------------- |
| `start.course`          | What do you want to learn? | Apa yang ingin Anda pelajari? | What do you want to learn? | Apa yang ingin kamu pelajari? |
| `start.learnIndonesian` | Learn Indonesian           | Belajar bahasa Indonesia      | Learn Indonesian           | Belajar Bahasa Indonesia      |
| `start.learnEnglish`    | Learn English              | Belajar bahasa Inggris        | Learn English              | Belajar Bahasa Inggris        |
| `start.language`        | Game language              | Bahasa permainan              | Game language              | Bahasa permainan              |
| `start.play`            | Start playing              | Mulai bermain                 | Start playing              | Mulai bermain                 |

The two language names are not translated: each is shown in its own language, so a player who reads only one can find it (`language.en` "English", `language.id` "Bahasa Indonesia"; both in `same-in-both.ts`).

## Choices

- **Anda, not kamu.** Google's own rendering uses the informal _kamu_; the game's other strings address the player as _Anda_ ("Data simpanan terakhir Anda rusak"), so the screen keeps the same register.
- **bahasa in lower case.** Google capitalised _Bahasa_; the game's own Indonesian already writes it in lower case before a language's name (13 of 15 uses in `apps/site/src`, the courses and docs/translations, counted 2026-12-26), so the screen does the same. The official spelling guide (ejaan.kemdikbud.go.id) could not be reached to quote its rule.
- **Mulai bermain, not Main.** A first draft "Play" / "Main" read back as "Play", but Google's own rendering was "Bermain", so the two readers disagreed; "Start playing" / "Mulai bermain" read back exactly, matching "Mulai permainan baru" already in the catalogue.

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-26; the official kbbi.kemdikbud.go.id did not resolve.

- _belajar_ (kbbi.web.id/ajar): "berusaha memperoleh kepandaian atau ilmu".
- _mempelajari_ (kbbi.web.id/ajar): "belajar (sesuatu) dengan sungguh-sungguh; mendalami (sesuatu)".
- _permainan_ (kbbi.web.id/main): "sesuatu yang digunakan untuk bermain; barang atau sesuatu yang dipermainkan; mainan".
- _bermain_ (kbbi.web.id/main): "melakukan sesuatu untuk bersenang-senang".
- _mulai_ (kbbi.web.id/mulai): "mengawali berbuat (bertindak, melakukan, dan sebagainya)".
