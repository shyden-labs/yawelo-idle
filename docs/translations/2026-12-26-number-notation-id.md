# Number notation: the spoken form of a very large or very small number, Indonesian (#129)

The shared number formatter (#129) shows numbers from a million up to a quadrillion in the browser's own CLDR compact forms ("1.2 million", "1,2 juta"; "1.2M", "1,2 jt"), which need no translation of ours. Past that, and below 0.01, it shows scientific notation ("1.5e400"), which screen readers misread (research H10). For those numbers the formatter gives a spoken label from one template. The Indonesian was drafted by Claude (the writer) and read back into English by Google Cloud Translation (the independent reader) before it was committed; Google's own English-to-Indonesian translation is shown beside it as a second, independent rendering. Run 2026-12-26 with the shared key (`scripts/google-read-back.ts`), counted in the shared ledger. Status: `claude-checked` (D18).

| Key                    | English                                         | Indonesian (writer: Claude)                | Google read-back id→en                       | Google's own en→id                         |
| ---------------------- | ----------------------------------------------- | ------------------------------------------ | -------------------------------------------- | ------------------------------------------ |
| `number.timesTenToThe` | {mantissa} times ten to the power of {exponent} | {mantissa} kali sepuluh pangkat {exponent} | {mantissa} times ten to the power {exponent} | {mantissa} kali sepuluh pangkat {exponent} |
| (filled example)       | 1.5 times ten to the power of 400               | 1,5 kali sepuluh pangkat 400               | 1.5 times ten to the power of 400            | 1,5 kali sepuluh pangkat 400               |

## Sources

- KBBI, _pangkat_ (mathematics): a number multiplied by itself a given number of times; "sepuluh pangkat n" is how 10ⁿ is read aloud.
- KBBI, _kali_: multiplication ("perbanyakan").
- Google's own English-to-Indonesian rendering, identical to the draft.

The slots are filled by the formatter: `{mantissa}` in the player's language's decimal form (1,5 in Indonesian), `{exponent}` as digits.
