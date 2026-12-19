# Candidate word pools

Written by `npm run word-pools` (#105). Do not edit.

## Sources

- **wiktionary-id**: https://kaikki.org/dictionary/Indonesian/kaikki.org-dictionary-Indonesian.jsonl.gz, retrieved 2026-12-19, SHA-256 `b4dbd2267b7f60e7d28ae6acc4d470bc055ca27e039646f9ec278759fe386443`, licence CC-BY-SA-4.0
- **wiktionary-en**: https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz, retrieved 2026-12-19, SHA-256 `4d03b6cba283744756c57ff661c2c6cbfe34fcf8ff513a966576cf7d97e91a99`, licence CC-BY-SA-4.0
- **frequency-id**: https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/id/id_50k.txt, retrieved 2026-12-19, SHA-256 `f2eea0da9735b7040efbfa813f5f875ec931de5a0ec70a6f28213ea60a87bb38`, licence CC-BY-SA-4.0
- **frequency-en**: https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_50k.txt, retrieved 2026-12-19, SHA-256 `5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458`, licence CC-BY-SA-4.0
- **cefr-j**: https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/cefrj-vocabulary-profile-1.5.csv, retrieved 2026-12-19, SHA-256 `b0dd3c635f1c9a4fdf1490c7e5b7c48e8bbe55b652ad0c9860a95f98e10ae498`, licence LicenseRef-CEFR-J

LicenseRef-CEFR-J: Free for research and commercial use when cited (terms read 2026-12-19). It only decides which English words are A1 to B1.

## How each word got its level

English: the level the CEFR-J Wordlist 1.5 gives the word as that part of speech. A word it puts at B2, or does not list, is left out.

Indonesian: no openly licensed CEFR list was found, so the level is an estimate from frequency. The most frequent usable words fill bands the size of CEFR-J's: A1 1066, A2 1244, B1 2140.

## Counts, in lemmas

| Language | Read | Not in the frequency list | No usable sense | Above B1 | Excluded | Kept | A1 | A2 | B1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| id | 35407 | 24804 | 916 | 5237 | 50 | 4400 | 1058 | 1233 | 2109 |
| en | 1396111 | 1358722 | 11202 | 21951 | 13 | 4223 | 1006 | 1291 | 2240 |

A lemma with two parts of speech can count at two levels.
