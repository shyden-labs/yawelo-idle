# Layered prestige, the lottery, the story book, language varieties and culture scopes

Story #329 under epic #328. Operator decisions of 2026-10-04 (11:04 to 11:45 UTC), taken in one brainstorm and approved section by section (sections 1 to 5 at 11:16 to 11:17 UTC, section 6 at 11:30 UTC, the daily visit at 11:45 UTC). Every decision is listed in §1 with its time; the rest of this page specifies them. It extends the main design spec ([`2026-10-01-yawelo-idle-design.md`](2026-10-01-yawelo-idle-design.md)), which is amended where these decisions change it (main spec §17, pass 13).

**Figures.** A figure here is either measured, with its source, or marked _(estimate)_. Every estimate becomes a pacing-bot target (#35's bots, `npm run pacing:sweep`), so the bots measure it before launch and the figure is then replaced by the measurement.

**Fixed by the approved main spec, never re-asked:** a reset never undoes learning (DN3); every reset previews exactly what is kept and gained (DN6); reviewing is never required to progress (D1); nothing that affects progress or learning is sold (DN12); no expiring content or false scarcity (DN13); seasonal content is never missable for good (DN15); missed days are never punished (DN16); at most three visible currencies per layer (DN8, H9).

## 1. Decisions (2026-10-04, UTC)

| #   | Time  | Decision                                                                                                                                                                                                                        | Section    |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| P1  | 11:04 | Many deep prestige layers, not one layer after the finale.                                                                                                                                                                      | §2         |
| P2  | 11:05 | About a year of new layers for a Casual player before only endless play remains.                                                                                                                                                | §2         |
| P3  | 11:05 | Layer 2 at launch. Every layer is designed now so the core and the save format are ready; layers 3 and up ship as updates, each before a player could reach it.                                                                 | §2, §8     |
| P4  | 11:06 | Layer 2 is triggered by the Mudik finale (the homecoming). Mastery mode folds into it.                                                                                                                                          | §3         |
| P5  | 11:06 | New voyages mix deeper vocabulary tiers on the same towns with new regions.                                                                                                                                                     | §3.6       |
| P6  | 11:07 | Web gets everything: no region is locked to a platform (reverses D2's web limit; #237 changes).                                                                                                                                 | §11        |
| P7  | 11:07 | Free everywhere, plus an optional one-off supporter pack: cosmetics only, never progress (D2 amended; the store stories #271 to #284 change).                                                                                   | §11        |
| P8  | 11:08 | A homecoming resets the route position, Stamps and stamp upgrades. Kept: learning, culture cards, grammar, Insight upgrades and Pemandu.                                                                                        | §3.1       |
| P9  | 11:08 | The layer-2 currency (working name Oleh-oleh, souvenirs; named per course) buys a tree of unlocks with real choices (branches such as Trade, Travel, Scholar and Culture), plus a small bonus per souvenir ever earned.         | §3.2, §3.3 |
| P10 | 11:09 | Voyage pace for a Casual player: faster, then steady. Voyage 1 about 24 days, voyage 2 about 14, later voyages 10 to 14. These become pacing CI bounds.                                                                         | §3.7       |
| P11 | 11:09 | Every 3rd voyage brings new content (alternating deeper CEFR tiers and new regions); the voyages between replay the route with chosen modifiers paying bonus souvenirs. About 8 to 10 content packs a year, shipped as updates. | §3.6       |
| P12 | 11:11 | The base language variety is a free setting from day one; local dialects are prestige unlocks (phrase packs and culture cards).                                                                                                 | §9         |
| P13 | 11:10 | Culture for each course: country-wide and region-specific culture in the right places, for Indonesia and for the English-speaking countries alike.                                                                              | §10        |
| P14 | 11:11 | Three culture scopes (country, region, town). About 18 cards per region at launch instead of 12.                                                                                                                                | §10        |
| P15 | 11:12 | Layer 3, Generations: pass the journey to the next generation; currency heirlooms (pusaka); family members run voyages in parallel on different routes. Resets voyages, souvenirs and the souvenir tree, never learning.        | §8.1       |
| P16 | 11:13 | Four layers in the year: Set Sail, Homecoming (about day 24), Generations (about month 4), Tour Guide (about month 8), then endless play (about month 12).                                                                      | §2, §8     |
| P17 | 11:13 | The souvenir tree is respecced for free at each homecoming (refund and re-choose when setting out; locked during a voyage).                                                                                                     | §3.3       |
| P18 | 11:14 | Story: a growing family story. The full Mudik story at the first homecoming; each later homecoming adds a short cloze chapter built from that voyage's words; content voyages add longer ones; it leads into Generations.       | §3.5       |
| P19 | 11:14 | Modifiers are optional and stackable, picked when setting out, each adding souvenirs, unlocked over time through the tree; never making reviewing required.                                                                     | §3.4       |
| P20 | 11:15 | Architecture: one shared prestige framework, described as data in `balance.ts`, plus each layer's own mechanic as its own module. Set Sail migrates onto the framework first, proven bit-identical by the golden log.           | §2.1       |
| P21 | 11:18 | A lottery unlocked by hard work, with duplicates paying a consolation; shards (every shard of an item unlocks it); every unlocked story is rewatchable in a book whose locked pages show blank.                                 | §4 to §6   |
| P22 | 11:22 | A pull costs Insight, and the lottery becomes the Insight sink (replacing the production-boost sink idea, #139). Never bought with money; the supporter pack never grants pulls; odds are shown.                                | §4         |
| P23 | 11:26 | Prizes: cosmetics, collectibles and small temporary production boosts. Luck touches pace slightly, so the bots model pulls and ranked replay validates draws from a seeded stream.                                              | §4.3       |
| P24 | 11:28 | Shards are for random items (always one not yet owned), dropped by duplicates (plus a little Insight back) and by hard-work moments, from a seeded stream.                                                                      | §5         |
| P25 | 11:30 | "Replay" means rewatching an unlocked story at any time; rewatching pays nothing and changes nothing.                                                                                                                           | §6         |
| P26 | 11:30 | Section 6 (lottery, prizes, shards, book) approved as specified in §4 to §6.                                                                                                                                                    | §4 to §6   |
| P27 | 11:45 | Daily visits: a small gift on the first open each day with rare seeded luck, and milestones on total days played. A missed day delays, never resets.                                                                            | §7         |

Two corrections were told to the operator during the brainstorm and are part of the design: the Pecorella rule is "souvenirs per day must not rise by coming home sooner" (§3.2); town cards are base content, and the Culture branch unlocks dialect packs and extra cards (§10). One claim was corrected: the research does not say gacha idles' top complaint is powerlessness against luck; it lists gacha idles only under H9 (too many currencies).

## 2. The year and the framework

| Layer | Name        | Reached (Casual)                     | Resets                                 | Currency           | Ships  |
| ----- | ----------- | ------------------------------------ | -------------------------------------- | ------------------ | ------ |
| 1     | Set Sail    | each destination                     | Encounters, Understanding              | Passport Stamps    | launch |
| 2     | Homecoming  | about day 25 _(measured, see below)_ | route position, Stamps, stamp upgrades | souvenirs          | launch |
| 3     | Generations | about month 4 _(estimate)_           | voyages, souvenirs, souvenir tree      | heirlooms (pusaka) | update |
| 4     | Tour Guide  | about month 8 _(estimate)_           | outlined in §8.2                       | outlined in §8.2   | update |
| —     | endless     | about month 12 _(estimate)_          | —                                      | —                  | update |

The Casual persona's finale was about day 24 when these decisions were taken (#35's pacing bots, 2026-10-04), and is **day 25.044** in develop's pacing report today (commit 1213a62e, CI run 52047684525, read 2026-12-27), inside its CI bound of 21 to 35 days (`packages/bots/src/targets.ts`). Every other time is an estimate and a pacing-bot target. Learning (words, their ranks and memory), culture cards and grammar are never reset by any layer (DN3).

### 2.1 One framework, each layer's mechanic its own module

Every layer is the same kind of thing, described as data in `packages/core/src/balance.ts`:

- **trigger:** when the layer's reset becomes available;
- **reset list:** what it clears, and by omission what it keeps;
- **currency and gain:** what it pays and the formula;
- **preview:** the screen shown before confirming, listing exactly what is kept and gained (DN6);
- **times done:** a counter per layer;
- **ever-earned bonus:** a small permanent bonus per unit of the layer's currency ever earned, spent or not (as stamps do today, #29).

A layer's own mechanic (Homecoming's tree and modifiers, Generations' parallel travellers, Tour Guide's groups) is a separate module that the framework calls. **Set Sail migrates onto the framework first**, before any layer-2 code: the golden log (a recorded seeded run) must replay bit-identical before and after the migration.

**Saves:** the save format gains one record per layer (times done, currency held, currency ever earned, the layer's own state) at launch, so layers 3 and 4 need no save migration of their own when they ship; each migration still has its own test (main spec §6.5).

## 3. Layer 2: Homecoming

### 3.1 The trigger and the reset

The **Mudik finale** (main spec §4.7) is the first homecoming: completing region 3 tells the Mudik story, then offers the first homecoming. Every later voyage ends the same way, at its last destination.

- **Resets:** route position (the player sets out again from region 1's first destination), Passport Stamps and stamp upgrades.
- **Kept:** learning, culture cards, grammar nodes, Insight upgrades and Pemandu (automation stays unlocked, so a new voyage is never slower to idle than the last).
- Mastery mode (main spec §4.7) folds into this: replaying destinations with scaling goals is what a new voyage is. Mastery mode as built in M1 (`packages/core/src/sail.ts`, described in [`2026-10-01-m1-core-simulation-design.md`](2026-10-01-m1-core-simulation-design.md)) stays until the framework story migrates Set Sail (§2.1); the homecoming story then replaces it. **Replaced by #1368:** the homecoming is `packages/core/src/homecoming.ts`; a sail never goes back, and a voyage's goals grow x 1.5 per homecoming (`BALANCE.voyage.goalGrowthPerVoyage`).

### 3.2 Souvenirs

The layer-2 currency, working name **Oleh-oleh (souvenirs)**, is named per course in the content (its `en-id` and `id-en` names go through the content review gates, main spec §5.5).

- **Gain** follows Pecorella's rule (research §2.1 and research §2.2; Pecorella, part III): **souvenirs per day must not rise by coming home sooner**. The gain grows with the voyage's whole progress (as Set Sail's grows with `sqrt(U_run / U_goal)`), and its constant is tuned by the bots so that ending a voyage early never pays more per day than finishing it.
- **Ever-earned bonus:** a small global production bonus per souvenir ever earned, spent or not; its size is tuned by the bots _(estimate: of the order of stamps' +10%, to be measured)_.
- Visible currencies per layer stay at three or fewer (DN8): during a voyage the player sees Understanding, Insight and Stamps; souvenirs show on the homecoming and tree screens.

### 3.3 The souvenir tree

Souvenirs buy unlocks on a tree with real choices: branches such as **Trade** (production), **Travel** (Journeys and route speed), **Scholar** (Insight and review rewards, never making reviewing required) and **Culture** (dialect packs and extra culture cards, §9 and §10). A node's effect is shown with its numbers before buying (DN6, H7).

- **Respec is free at each homecoming:** when setting out, every node can be refunded and re-chosen. During a voyage the tree is locked.

### 3.4 Modifiers

Optional, stackable rules picked when setting out, each adding bonus souvenirs at the homecoming. Examples: **No Pemandu**, **Slow tide**, **Bahasa-only day** (target language only in the UI, named per course; the main spec's post-launch challenge folded in here), **Local voyage**. Modifiers unlock over time through the tree.

- A modifier never makes reviewing required (D1).
- Each modifier's souvenir bonus is shown on the setting-out screen before confirming.

### 3.5 The family story

A growing family story told in cloze form with words the player has picked up:

- the full Mudik story at the first homecoming (main spec §4.7);
- each later homecoming adds a short cloze chapter built from that voyage's words;
- content voyages (§3.6) add longer chapters;
- it leads into Generations (§8.1).

Every chapter is content and carries the same review block as story lines (main spec §5.2). Chapters are kept in the story book (§6).

### 3.6 Voyages and content packs

- **Every 3rd voyage is a content voyage:** it brings new content, alternating a deeper CEFR tier on the same towns with a new region.
- **The voyages between** replay the route with the player's chosen modifiers.
- About **8 to 10 content packs a year** _(estimate)_, shipped as updates. The first content voyage is voyage 4, about day 60 for a Casual player _(estimate: 24 + 14 + 10 to 14 days)_, so the first pack is due about two months after launch.

### 3.7 Pacing targets

For a Casual player _(estimates, becoming pacing CI bounds when layer 2 is built)_: voyage 1 about 24 days, voyage 2 about 14, later voyages 10 to 14. The bots also check Pecorella's rule (§3.2): for every persona, an earlier homecoming never yields more souvenirs per day.

### 3.8 Screens

The homecoming preview (kept and gained, DN6), the setting-out screen (tree respec, modifiers with their bonuses), the tree and the voyage counter. Every screen is unfolded only when it can be used (DN7).

## 4. The lottery

### 4.1 Unlock and price

- The lottery **unfolds** the first time the player holds a pull's worth of Insight with no other Insight purchase on offer (DN7).
- **One pull or ten pulls**, at a flat Insight price tuned by the bots.
- **It is the Insight sink** (replacing the production-boost sink idea, #139).
- **Never sold:** no pull, ticket or currency for pulls is bought with money; the supporter pack (§11) never grants pulls; supporter cosmetics are never in the pool.
- **No daily limits, timers or expiring banners** (DN13).
- **Odds per rarity are shown on the pull screen.**

**Why disclose odds although nothing is paid:** read during the brainstorm, 2026-10-04: Ukie's 2023 principles on paid loot boxes ask for probability disclosure and parental consent for under-18s; Belgium's Gaming Commission ruled paid loot boxes illegal gambling in 2018. Yawelo's lottery is earned only, so neither applies, and the odds are shown anyway.

### 4.2 Draws

Draws come from the lottery's **own seeded stream**, separate from every other stream, so ranked replay (main spec §10.2) can verify every draw. The pacing bots pull with a simple policy, and the CI pace bounds must hold with boosts included.

### 4.3 Prizes

- cosmetics;
- titles and badges;
- collectibles (vignettes, postcards), kept in the book (§6);
- **stored small production boosts**, switched on by the player when they choose _(example: +10% for a day; the size is tuned by the bots)_. A boost never touches learning or review (DN12).

### 4.4 Duplicates

A duplicate pays **a random shard (§5) plus a little Insight back**.

### 4.5 The pacing sweep (#35's finding)

The lottery's story carries an acceptance criterion to re-run `npm run pacing:sweep` once the lottery spends Insight, with the table in its PR. Both Phrasebook-cost rows must then shift some figure by more than the sweep's inert line (0.1% of that figure). Measured in #35 (2026-10-04 14:42 UTC): Phrasebook ×0.9 shifted nothing (0.000%) and ×1.1 at most 0.208%, because every persona held 14k to 33k unspent Insight, so those rows proved little; repeat-card Insight shifted real figures (2.0% at ×0.9, 15.6% at ×1.1).

## 5. Shards

- Shards are **of a specific item**, always one the player does not yet own, so a shard is never wasted.
- **Shards per item by rarity: 5, 10 or 20.** Collecting all of an item's shards unlocks it.
- **Dropped by:** lottery duplicates (§4.4) and **hard-work moments**: homecomings, newly Mastered words and returning Journeys.
- Drops come from a seeded stream, replay-verified (main spec §10.2).

## 6. The story book (travel journal)

Everything unlocked that tells a story is kept in a book of chapters: chapters per voyage and region, the homecoming family chapters (§3.5), culture postcards, dialect packs (§9) and lottery vignettes (§4.3).

- **Locked pages show blank; chapter titles are visible.**
- **Rewatching** any unlocked page is possible at any time and **pays nothing and changes nothing**.

## 7. The daily visit

There were no daily visits before this decision.

- **The first open each day** pays a small Insight gift, with a small seeded chance of a shard and a very rare chance of a super-rare item.
- **Milestones on total days played** (7, 30, 100, 200, 365, …) guarantee specials: a shard, then a rare item; an exclusive super-rare look or title at 100 and 365.
- **A missed day delays a milestone and never resets it** (H18, DN16). Never a streak.
- Seeded and replay-verified. "Day" follows the main spec's clock handling (main spec §3.5 and main spec §10.3).

## 8. Layers 3 and 4 (outline; a post-launch epic)

Designed now so the framework and the save format are ready (§2.1); built after launch, each shipped before a player could reach it.

### 8.1 Layer 3: Generations

Pass the journey to the next generation. Currency: **heirlooms (pusaka)**. Its mechanic: **family members as extra travellers**, running voyages in parallel on different routes. Resets voyages, souvenirs and the souvenir tree; never learning (DN3). Reached about month 4, after the second content voyage _(estimate)_. The family story (§3.5) leads into it.

### 8.2 Layer 4: Tour Guide

Leading groups, powered by Mastered words. Reached about month 8 _(estimate)_. Its reset list and currency are designed with its epic, through the framework (§2.1).

### 8.3 Endless play

From about month 12 _(estimate)_: modifier voyages, endless leaderboards and content packs.

## 9. Language varieties

- **The base variety is a free setting from day one.** English: British by default, American or Australian selectable. Indonesian: standard (baku) by default, colloquial Jakartan alongside. Answers accept the form of every base variety.
- **Local dialects are prestige unlocks:** phrase packs and culture cards, from the souvenir tree's Culture branch and on new-region voyages. Examples, English: Cockney, Yorkshire, Mancunian, West Country, New York, New Orleans, Inland North, California, Broad Australian. Indonesian and Malay varieties: Betawi and Jakartan slang, Manado, Ambonese, Papuan, Makassar Malay. "Batik Indonesian" was read as Betawi.
- Sources (read 2026-10-04): Wikipedia "List of dialects of English", "Indonesian slang", "Betawi language", "Malay trade and creole languages".
- **Lexicon:** a lexicon item gains per-variety forms (spelling or word per base variety) and dialect packs are content with the same review gates (main spec §5.2 and main spec §5.5). Without native speakers, every dialect pack ships `claude-checked` with its evidence, or not at all (D18).

## 10. Culture scopes

- **Three scopes:** **country-wide** cards, drawable anywhere in that country; **region** cards; **town** cards, paired with the town's dialect pack. On `id-en`, "country" means each country of the course (England or the UK, the USA, Australia).
- Town cards are base content; the Culture branch (§3.3) unlocks dialect packs and extra cards.
- **About 18 cards per region at launch instead of 12:** 3 regions × 2 courses × 18 = 108 cards, up from 72, so launch culture content grows by half.
- Content voyages (§3.6) add cards of each scope.
- Every card keeps its sensitivity note and the motif rule (main spec §4.2; CLAUDE.md content rule).

## 11. Business model

- **Free everywhere:** web, Steam and mobile get every region and every layer (D2 amended; main spec §6.4 entitlements no longer lock regions).
- **An optional one-off supporter pack:** cosmetics only, never progress, never lottery pulls, and its cosmetics are never in the lottery pool (DN12).
- The store stories #271 to #284 change where pricing appears.

## 12. Testing

- **Golden log:** Set Sail on the framework replays bit-identical (§2.1).
- **Pacing bots:** voyage times (§3.7), Pecorella's rule (§3.2), the lottery's pulls and boosts (§4.2) and the sweep (§4.5).
- **Replay:** every seeded stream (lottery, shards, daily gift) is verified by ranked replay (main spec §10.2).
- **Saves:** every layer's record round-trips, and each migration has its own test (main spec §6.5).
- **Screens:** every preview lists what is kept and gained, rendered and checked in light and dark mode.

## 13. Delivery

Stories under epic #328, filed 2026-12-27 by #329, each with full acceptance criteria, an Estimate and its Blocked-by links:

- #1366: the prestige framework with Set Sail migrated
- #1367: saves and migration
- #1368: the homecoming and souvenirs
- #1369: the souvenir tree
- #1370: modifiers
- #1371: the layer-2 pacing targets
- #1372: the layer-2 screens
- #1373: the base-variety setting and per-variety lexicon forms
- #1374: the dialect packs
- #1375: culture scopes
- #1376: the lottery core
- #1377: shards
- #1378: the lottery and pull screen
- #1379: the story book
- #1380: the daily visit gift and total-days milestones
- #1381: the supporter pack

Layers 3 and 4 are the post-launch epic #1382.

## 14. Review log

| Pass | Date       | Ran and found                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | 2026-12-27 | Mechanical (`.superpowers/sdd/329/check.py`, kept out of git): P1–P27 once each in order; every own, main-spec and research § reference resolves; every DN and H exists in the research; every repository path exists; every issue number resolves on GitHub; no placeholder; no first-person plural. First run found 4 references written without their document (fixed). Full read found 5: (1) the finale day was called measured from 2026-10-04 alone; re-read from develop's pacing report (day 25.044, run 52047684525); (2) "both spellings" with three English base varieties; (3) Bahasa-only day not named per course; (4) the loot-box rulings' reading date was unclear; (5) this log was empty. |
| 2    | 2026-12-27 | Mechanical checks re-run: none. Full read of this page against #329's AC1 list (framework; layer 2's homecoming, souvenirs, tree, modifiers, story and pacing targets; lottery; shards; book; daily gift; layers 3 and 4; varieties; culture scopes; business model): every item present. Main spec diff read against AC2: found 3: (1) its P-numbers were bare (now "prestige spec P22", and the log row says where they live); (2) removing "cosmetic IAP" from main spec §4.6 contradicted D2's kept seam (restored); (3) main spec §9's DN5 row still named Mastery mode (amended).                                                                                                                       |
| 3    | 2026-12-27 | Mechanical checks re-run: none. Searched `docs`, `apps/site/src` and `packages` for statements the decisions overturn (regions 1–2 on web, "continue on Steam", paid Steam, Mastery mode, 12 culture cards): found 1: the M1 core design and `packages/core/src/sail.ts` still build Mastery mode; §3.1 now says it stays until the framework story and is then replaced.                                                                                                                                                                                                                                                                                                                                     |
| 4    | 2026-12-27 | Mechanical checks re-run: none. Read every line changed since pass 1 on both pages, and §3 whole: no findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 5    | 2026-12-27 | After §13 gained the filed story numbers: mechanical checks re-run (every number resolves): none; §13 read whole against #329's AC4 list: all 16 present, layers 3 and 4 as epic #1382: no findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
