# Handover: Yawelo Idle

**Written:** 2026-12-25 22:48 WIB (nonstop run). One checkout only (`git switch -c`; run `npm ci` after switching branches). No Colima, simulator or USB claim. This file lives on branch `handover/2026-12-19` (made from develop; `handover/2026-10-17-d` holds the older history and cannot be pushed any more, its lint is out of date). Outside waits: Shyden's parked steps; repo-template's next release (for #1255).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages. **The /nonstop run is on** (`~/.claude/skills/nonstop/SKILL.md`): register, then the loop.
2. #111, #112, #113, #114, #116 and #117 are shut with evidence. #118 stays OPEN for AC5, which waits on #119 (measured today: 3.10 and 4.28 days against a target of 1 to 3).
3. **#1238: both slices merged**, each after a green DEV proof; it stays open (Todo) only for TEST and production at the next release. #1273 and #300 are shut with evidence. #1279 (P0, the roadmap check after a deploy) and #107 (review tool, `npm run review`) are shut too. Develop is at 60f27eb4, its deploy-dev green.
4. **#119, waits for Google's quota** (16,000 characters a day, spent; back at 15:00 WIB on 2026-12-20): branch `feat/119-england-cards` at f9ac1f24 holds its three red tests; the cards, words and the four steps to finish are in `.superpowers/sdd/119/README.md`. No other text that needs a read-back can be committed before then.
5. **#380** stays open for AC6 (#141) and AC7; Todo. #1267's deploy-dev is 50478036159 (in progress at the last look).
6. **#1219, PR #1253** (draft, `1219-checks`, dbcc635f): all green except SonarCloud, which needs the repository secret (Parked 2). develop has moved on since b1a6d2f6: merge develop in again. Once green, give Shyden the exact `repo-setup.ts` command (template guide step 5, v0.4.3). Do not merge it before that step. Run `npm ci` after switching to it.
7. **#1255** (P0, stalled Node download): waits for repo-template v0.5.0, which holds `fetch-node` (merged there); its tag waits for Shyden's word, and that session will message when it lands.
8. **#52 merged** (PR #1272, 3b396b6b, DEV proof run 50500015727 green); it stays open (Todo), its comment of 2026-12-19 says for what.
   **#125 merged** (PR #1281), deploy-dev green, Todo, commented; open for Parked 7 and AC6.
   **PR #1305 merged** (81f5eabb): domutils and the selector parser fixed; #1284 to #1289 shut with evidence. Every PR below was updated from develop (`gh pr update-branch`) and is in CI; read each by name before merging.
   **P0: PR #1304** (`fix/1303-svelte-warnings`, P0 #1303): a Svelte warning fails its unit test; cause measured and fixed. Merge when green.
   **P0: PR #1307** (`fix/1306-worker-crons`, 32c06ac4, P0 #1306): `cf` can never clear a cron (measured in `@cloudflare/config` 1.3.0), so a check after every deploy fails on any cron a Worker's config does not declare. Its first board-orphans run failed only because #1306 went In Progress before the push; the PR's next run judges it again. Merge when green, then read the next DEV deploy's log for "runs no cron" on all three DEV Workers (AC3) and comment; TEST and PROD are read at the next release. Parked question 8 below.
   **#126**, PR #1282 (`feat/126-motifs`): generator loads after the first paint; merge when green, then shut #126 with evidence after its DEV deploy.
   **#108**, draft PR #1283 (`feat/108-review-decisions`, stacked on #126): server code pushed; after #1282 merges, update it from develop, read CI, make it ready.
   **Drafted aside:** #115's seven opening lines, `.superpowers/sdd/115/beats-en.md` (needs Google read-back; quota back each day at 15:00 WIB).
   **Clean-up** (claimed `~global` 2026-12-25): done B3 (one merged branch), B4 (four scratch folders), D1 (remote clean), two memories (Wrangler). Not done: A (machine-wide), B1 rest, C, D2 to D4. Finish with `~/.claude/scripts/cleanup-done.sh yawelo-idle '~global'`.
   c. `Motif.svelte`: a `<div class="motif" aria-hidden="true">` filled by an attachment (DOMParser as `image/svg+xml`, then `document.importNode`), absolutely placed behind the words, `opacity: var(--motif-strength)`. `theme.css`: `--motif-strength: 0.2` in `:root`. `Shell.svelte`: `<header>` (relative, isolated, padded) holding the kawung motif (`bg`, `gold`, `jawa-accent`) and the `<h1>`.
   d. The site's own use of motifs is part of the same choice as Parked 7.
   The bug is miniflare's own (its `fetch` drops the response it copies); reporting it to Cloudflare is Parked 5.
   **Next:** #126 (motif drawings) and #127 (language switch, course choice), which build on #125; #288 (its music is Shyden's taste to pick: build the intake with CC0 sounds, park the tracks). `node .superpowers/sdd/ready.ts` lists every open ticket nothing blocks, by Priority. `board-next.ts` names #425, which waits on Shyden. #956: the daily check is red for the failed css-what update of 2026-12-15 alone; it should turn green by itself about 2026-12-23. Do not shut it before a green run.
9. Waiting on others: #425 (Shyden's dashboard steps), #1158 and #971 (a failing run to measure), #1149 (first device code).

Tools kept in `.superpowers/sdd/112/`: `build-words.mjs` (Indonesian) and `build-en.mjs` (English) add drafted words with their evidence, `sort.mjs` orders by level, `camen.mjs` checks Cambridge, `rbin.mjs` lists lines not yet read back, `pace.ts` and `pace2.ts` play the real course. `.superpowers/sdd/board-status.sh "<status>" <issue>...` moves tickets. The real courses are `packages/content/courses/{en-id,id-en}.json`. The shared test lock is busy, so batch test runs. stash@{0} (from #1231's merged branch) is left alone.

## Shyden's answers (2026-12-19, relayed by the repo-template session)

1. **#1219 coverage limit: reset to the measured figure.** Done on `1219-checks` (c779d01a): 91 statements, 80 branches, judged over unit, guards, properties and pacing (CI measured 91.4 / 80.7, run 50456239056). Integration and the Worker suites are still measured, for SonarCloud alone.
2. **#1219 planting step: removed** (same commit).
3. **#1224, one deploy-prod dispatch from main: NOT started.** A relayed yes does not approve a production workflow. Ask Shyden in this session; on his own word, tell him just before, run it ONCE, read the refusal, and cancel nothing else. If an approval request appears he will reject it.
4. **#1120: shut**, saying the rollback is untried for real.
5. **#110: keep kawung and parang**, each record stating the palace's rule and why the game may use it. Built: PR #1263.

## Parked for Shyden

1. #1224's dispatch (3 above).
2. **#1219, blocks #1253:** add `SONAR_TOKEN` as a repository secret (today it is only in the `sonarcloud` environment and for Dependabot): `gh secret set SONAR_TOKEN --repo shyden-labs/yawelo-idle`, pasting the token. If the value was not kept, make a NEW token on sonarcloud.io and leave the others alone. Everything else on #1253 is green at dbcc635f.
3. **#52, staff reports:** a Cloudflare Access application for the staff address (SSO with MFA, one service token) and a rate-limit rule on the dev zone for `/v1/content-reports`. Industry standard: Access in front and the token checked by the Worker, as Cloudflare documents. I need only the team address and the audience tag, neither secret.
4. Steps only he can do: `repo-setup.ts` for Yawelo once #1253 is green (tell him the exact command then); one sign-in to dev.yaweloidle.com in each of Safari, Firefox and Edge (#1078); the billing page read and Web Analytics switch (#425).

5. **Report #1273's cause to Cloudflare?** miniflare's `fetch` returns `new Response(response.body, response)`, so a garbage collection can empty the body. Options: an issue on cloudflare/workers-sdk from your account (industry standard for an open-source dependency's bug; recommended, about 2 minutes, I write the text), or nothing: our own helper already avoids it. It needs your account, so I have not posted anything.

6. **#1072, privacy pages in production** (ShyDesk's shydesk#78, #62 and #191 wait on it; that session was told): the approved notice sends requests to `/support`, which production does not have. Options: privacy and support together in the next production release (recommended: a notice needs a working contact route, UU 27/2022 and GDPR Art. 12 and 13); privacy alone, with a dead link; or wait for the full site. Full text on the ticket.

7. **#125, the website's colours:** the ticket (2026-10-04) asks the site and the game to share one colour sheet, but the site's navy and mint were approved later (#1190 and others). Keep both as they are (recommended: nothing visible changes), or move the site to the game's indigo and gold.

8. **Report `cf`'s missing way to clear a Worker's crons to Cloudflare?** `@cloudflare/config` sets `triggers.crons` only when the list has entries, so a config can never remove a cron (#1306). Options: an issue on cloudflare's `cf` repository from your account (industry standard for an open-source tool's bug; recommended, I write the text), or nothing: #1307's after-deploy check catches a leftover cron.

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 2026-12-25 22:47 WIB (65 past updates in the toggle), the first clear point of 2026-12-25.

## Night log

Older lines: `.superpowers/sdd/night-log.md`.

- 2026-12-25 22:28 WIB: #126's budget fixed and pushed; #108's server pushed; #1303 filed (P0) and fixed, PR #1304; the domutils audit (#1284 to #1289, added to the board at P0) fixed, PR #1305.
- 2026-12-25 22:48 WIB: #1305 merged, six audit tickets shut. #1306 found (cf leaves crons; the #1188 test was lost in #1238), filed P0, built: PR #1307. Progress page refreshed. Cleared here.
