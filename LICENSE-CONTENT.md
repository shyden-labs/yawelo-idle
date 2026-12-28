# Content licences

Yawelo Idle's **code** is licensed under Apache-2.0 (`LICENSE`). Its **course content** — lexicon items, example sentences, grammar nodes, culture cards, story lines, motifs and art under `packages/content` — and the game's **UI strings** under `packages/ui/src/i18n` are licensed **per item**. Every item records its licence and its source, and CI refuses an item whose licence is missing or not one of these two, an item citing a source not in the sources registry (`SOURCES` in `packages/content/src/index.ts`), and an item from a CC BY-SA source under any licence but CC BY-SA 4.0.

| Licence                                                                 | SPDX id           | Applies to                                                                                                                         | Full text                                                      |
| ----------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Creative Commons Attribution-ShareAlike 4.0 International               | `CC-BY-SA-4.0`    | Any item adapted from CC BY-SA material, such as Wiktionary or Kaikki extracts. ShareAlike requires it to stay under this licence. | [`LICENSES/CC-BY-SA-4.0.txt`](LICENSES/CC-BY-SA-4.0.txt)       |
| Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International | `CC-BY-NC-SA-4.0` | Original work by Shyden Labs: story lines, culture cards, motifs, art, original example sentences and UI strings.                  | [`LICENSES/CC-BY-NC-SA-4.0.txt`](LICENSES/CC-BY-NC-SA-4.0.txt) |

## Attribution

Attribute content to **"Yawelo Idle, Shyden Labs"**, together with the upstream source named in the item's `source` field. The game's attribution screen lists every source.

## Coarse-word lists

`packages/content/src/coarse-words.ts` copies two lists of rude words so that the build can refuse a course that teaches one without a caution. They are not part of the game. The Indonesian list is by Muhammad Okky Ibrohim and Indra Budi ([source](https://github.com/okkyibrohim/id-multi-label-hate-speech-and-abusive-language-detection), CC BY-NC-SA 4.0). The English list is [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0). Both were put in lower case, with repeats removed.

## Candidate word pools

The word lists in `tools/word-pools/pools` are where drafting starts; they are not part of the game. They are adapted from [Wiktionary](https://en.wiktionary.org/) (through [Kaikki](https://kaikki.org/)) and [FrequencyWords](https://github.com/hermitdave/FrequencyWords), and licensed CC BY-SA 4.0. English levels come from the CEFR-J Wordlist Version 1.5, compiled by Yukio Tono, Tokyo University of Foreign Studies, retrieved through [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj). Each file's address, date and checksum are in `tools/word-pools/pools/report.md`.

## Not licensed

The Yawelo Idle name and logo are not covered by either licence. See [`TRADEMARKS.md`](TRADEMARKS.md).

The promo video in `apps/site/media/` (all rights reserved, operator 2026-10-16) is not covered by either licence: it may be watched where it is published, and not reused. It also shows the Yawelo Idle wordmark.
