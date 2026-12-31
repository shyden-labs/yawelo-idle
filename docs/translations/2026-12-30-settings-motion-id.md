# Settings, Motion row, Indonesian (#144 AC2)

The Settings dialog's Motion row (#144 AC2): the reduced-motion override, whose default follows the device's `prefers-reduced-motion` (WCAG 2.2 SC 2.3.3, Animation from Interactions). Shyden approved the English as drafted on 2026-12-29 and again on 2026-12-30 (Q5, the /nonstop question rounds). The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader, `scripts/google-read-back.ts`) before it was shown to him, on 2026-12-29, and its short labels read back again in context on 2026-12-30.

| Key                      | English                               | Indonesian (writer: Claude)                     | Google read-back id→en                          | Google's own en→id                                     |
| ------------------------ | ------------------------------------- | ----------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| `settings.motion`        | Motion                                | Gerakan                                         | Movement                                        | Gerakan                                                |
| `settings.motionHelp`    | How much the game moves and animates. | Seberapa banyak gerakan dan animasi dalam game. | How much movement and animation is in the game. | Seberapa banyak permainan ini bergerak dan beranimasi. |
| `settings.motion.system` | Same as this device                   | Sama seperti perangkat ini                      | Just like this device                           | Sama seperti perangkat ini                             |
| `settings.motion.reduce` | Less motion                           | Kurangi gerakan                                 | Reduce movement                                 | Gerakan yang lebih sedikit                             |
| `settings.motion.full`   | Full motion                           | Gerakan penuh                                   | Full movement                                   | Gerakan penuh                                          |

## Choices

- **Kurangi gerakan, not Gerakan yang lebih sedikit.** Google's own rendering is a longer phrase ("fewer movements"); the imperative _Kurangi gerakan_ ("reduce motion") is shorter on a radio label and reads back as the setting's name.
- **game, not permainan,** in the description, as the catalogue's other lines say.
- **Anda is not needed.** No line addresses the player directly.

## Label audit (three words or fewer)

Read back inside the sentences the screen implies, since a short label is ambiguous out of place (2026-12-30):

- "Bagian Gerakan di Pengaturan mengatur animasi dalam game." → "The Movement section in Settings controls in-game animations."
- "Pilih Kurangi gerakan di Pengaturan agar animasi berhenti." → "Select Reduce motion in Settings to stop the animation."
- "Pilih Gerakan penuh agar semua animasi tetap berjalan." → "Select Full Motion to keep all animations running."
- "Pilih Sama seperti perangkat ini agar game mengikuti pengaturan perangkat." → "Select Same as this device to have the game follow the device settings."

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2026-12-30.

- _gerakan_ (kbbi.web.id/gerak): "perbuatan atau keadaan bergerak (air, laut, mesin)".
- _animasi_ (kbbi.web.id/animasi): "acara televisi yang berbentuk rangkaian lukisan atau gambar yang digerakkan secara mekanik elektronis" (first part of the sense).
- _sama_ (kbbi.web.id/sama): "serupa (halnya, keadaannya, dan sebagainya), tidak berbeda; tidak berlainan".
- _perangkat_ (kbbi.web.id/perangkat): "alat perlengkapan".
- _mengurangi_ (kbbi.web.id/kurang): "mengambil (memotong) sebagian".
- _penuh_ (kbbi.web.id/penuh): "sudah berisi seluruhnya (tidak ada yang terluang lagi)".
- _banyak_ (kbbi.web.id/banyak): "besar jumlahnya; tidak sedikit".
- _seberapa_: no entry on kbbi.web.id/berapa; Google's own en→id of the line opens with the same words, _Seberapa banyak_.
