# Settings, Text size and Easier-to-read font rows, Indonesian (#144 AC1, AC3)

The Settings dialog's Text size row (#144 AC1: 100% to 200%, WCAG 2.2 SC 1.4.4 Resize Text) and Easier-to-read font switch (#144 AC3: a clear sans-serif with wider letter spacing, as the dyslexia style guides recommend). Shyden approved the English as drafted, with the clearer-font help line, on 2027-01-02. The choices show as percentages (100%, 125%, 150%, 175%, 200%) and are not translated.

| Key                         | English                                                                 | Indonesian (writer: Claude)                                                              | Google read-back id→en                                        | Google's own en→id                                                                         |
| --------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `settings.textSize`         | Text size                                                               | Ukuran teks                                                                              | Text size                                                     | Ukuran teks                                                                                |
| `settings.textSizeHelp`     | Makes every word in the game bigger or smaller.                         | Memperbesar atau memperkecil semua tulisan dalam game.                                   | Zoom in or out on all text in the game.                       | Membuat setiap kata dalam permainan menjadi lebih besar atau lebih kecil.                  |
| `settings.readableFont`     | Easier-to-read font                                                     | Font yang lebih mudah dibaca                                                             | Easier to read fonts                                          | Font yang lebih mudah dibaca                                                               |
| `settings.readableFontHelp` | A clearer font with more space between letters, in every menu and card. | Font yang lebih jelas dengan jarak antarhuruf yang lebih lebar, di semua menu dan kartu. | Clearer fonts with wider spacing, across all menus and cards. | Font yang lebih jelas dengan spasi antar huruf yang lebih lebar, di setiap menu dan kartu. |

## Choices

- **Memperbesar atau memperkecil semua tulisan, not Membuat setiap kata ... menjadi lebih besar atau lebih kecil.** Google's own rendering is a longer phrase; the two causative verbs say the same in fewer words, and read back as "Zoom in or out on all text".
- **jarak antarhuruf, not spasi antar huruf.** _jarak_ is KBBI's word for a gap between two things, and KBBI writes the bound form _antar-_ joined.
- **font** is kept: KBBI has no entry for it, and Google's own rendering keeps it too.
- **game, not permainan,** as the catalogue's other lines say. No line addresses the player, so _Anda_ is not needed.

## Label audit (three words or fewer)

Read back inside the sentences the screen implies (2027-01-02):

- "Buka Ukuran teks di Pengaturan agar tulisan dalam game lebih besar." → "Open Text size in Settings to make the in-game text larger."
- "Nyalakan Font yang lebih mudah dibaca di Pengaturan." → "Turn on Easier to read fonts in Settings." (five words, audited anyway)

## Sources

Quoted from kbbi.web.id, an unofficial copy of KBBI Daring (edition III), read 2027-01-02.

- _ukuran_ (kbbi.web.id/ukur): "panjang, lebar, luas, besar sesuatu; format".
- _teks_ (kbbi.web.id/teks): "wacana tertulis".
- _besar_ (kbbi.web.id/besar): "lebih dari ukuran sedang; lawan dari kecil".
- _kecil_ (kbbi.web.id/kecil): "kurang besar (keadaannya dan sebagainya) daripada yang biasa; tidak besar".
- _tulisan_ (kbbi.web.id/tulis): "hasil menulis; barang yang ditulis".
- _mudah_ (kbbi.web.id/mudah): "tidak memerlukan banyak tenaga atau pikiran dalam mengerjakan; tidak sukar".
- _membaca_ (kbbi.web.id/baca): "melihat serta memahami isi dari apa yang tertulis".
- _jelas_ (kbbi.web.id/jelas): "terang; nyata; gamblang".
- _jarak_ (kbbi.web.id/jarak): "ruang sela (panjang atau jauh) antara dua benda atau tempat".
- _huruf_ (kbbi.web.id/huruf): "tanda aksara dalam tata tulis".
- _antar-_ (kbbi.web.id/antar): "bentuk terikat dalam lingkungan atau hubungan yang satu dengan yang lain: antarbangsa; antarnegara; antarpulau".
- _lebar_ (kbbi.web.id/lebar): "lapang; tidak sempit".
- _font_: no entry on kbbi.web.id ("Maaf, tidak ditemukan kata yang dicari"); its _fon_ is the linguistic sound, not a typeface.

Google files: `.superpowers/sdd/144/size2-*.json` (read-backs of the final lines) and `size-*.json` (the first draft).
