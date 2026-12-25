# Handover: Yawelo Idle

**Written:** 2026-12-25 21:58 WIB (nonstop run). One checkout only (`git switch -c`; run `npm ci` after switching branches). No Colima, simulator or USB claim. This file lives on branch `handover/2026-12-19` (made from develop; `handover/2026-10-17-d` holds the older history and cannot be pushed any more, its lint is out of date). Outside waits: Shyden's parked steps; repo-template's next release (for #1255).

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
   **In hand: #126**, PR #1282 (ready), branch `feat/126-motifs` (`npm install` after switching). Built and pushed: generator, eight pictures, Motif component, kawung header, review tool picture, schema's three colours. Every browser test green (WebKit lesson: Playwright's screenshot adds an empty style there, so the header shot comes last in `shell.spec.ts`). **Last red: the first-paint budget** (20,862 of 20,000 bytes gzipped): the generator joined the first download. Plan: Motif loads `@yawelo-idle/motifs` with a dynamic `import()` (decoration, not first paint); its unit tests wait for the drawing.
   **Also: #108**, draft PR #1283, branch `feat/108-review-decisions` (stacked on #126). Remote holds 37ad679f (page + keys); local 35dc7912 adds the server code, NOT pushed on purpose: CI must first show `tests/integration/review-decisions.test.ts` red by name (run on 37ad679f: read it), then push 35dc7912. Decisions module, page, keys script and both test files are written; drafts in `.superpowers/sdd/108/`.
   Found, not yet ticketed: Svelte's `flush_sync_ignored` deprecation warning, 68 times in the unit run (VoyageMap tests, about once per test); a warning is a P0 defect: file it.
   Rules learned: never put a push and a long `gh pr checks --watch` in one Bash call (the push takes the shared test lock, so the watch held it for minutes); `tail` of a push hides its refusal: check `push rc` and `git ls-remote`.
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

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 2026-12-20 00:04 WIB (64 past updates in the toggle), the first clear point of 2026-12-20.

## Night log (2026-12-19)

Older lines: `.superpowers/sdd/night-log.md`.

- 16:40 WIB: #110 shut with evidence (deploy-dev 50467361562 green). #1264 merged (0dc06eef). #116 is PR #1265.
- 16:56 WIB: resumed by the watcher. #1265 merged (d84c28af). #105 built, its PR is open. Next: #380 AC1 to AC5.
- 17:18 WIB: develop's deploy-dev for d84c28af green. #105 is PR #1266, #380 is PR #1267, #112 is built (c2fbc047, not pushed). Next: #117.
- 17:33 WIB: #1266 merged (1e43866b). #1267 pushed again at b8043edc. #117 built (1855eb85), #113 drafted. Cleared here.
- 17:54 WIB: #1267 merged (76aa0931). #105 shut with evidence. #113 and #118 built, PR #1268 holds all four word tickets. Measured why later destinations come too slowly in the real courses: no culture cards yet. Blocker links turned round (#113 waits on #114, #118 on #119). #114 is being drafted.
- 18:02 WIB: #114 built (15acc0f1, not pushed); pacing on the real Jawa course is inside its target. #119 drafted, parked on Google's daily quota. Dependabot's daily check read: one old failure, nothing new.
- 18:18 WIB: resumed by the watcher. #1268 merged (c4eabd66). #114 is PR #1269. Read every P0 to P2 ticket: #1238 is the top one nothing blocks, so it is in hand; its dry runs are done.
- 18:37 WIB: #1269 merged (eb045ecc). #1238 slice 1 is PR #1270 (16,411 unit tests, types, lint and format green here). board-orphans had failed on #1269 because #112 and #117 were left In Progress after their merge; corrected.
- 18:46 WIB: #1270 corrected after its first CI run. Slice 2 of #1238 under way: the game and the site build with `cf`, their suites converted and type-checked. Cleared here.
- 19:10 WIB: resumed by the watcher. #1270's second CI failure reproduced in a container, corrected and pushed (2a4b6648). Slice 2 of #1238: every Worker and workflow moved to `cf`, Wrangler uninstalled; its leftovers are listed. Stopped by the usage limit.
- 20:30 WIB: resumed by the watcher. Six content tickets shut. #1270's DEV deploy failed at its migrations step, corrected and dispatched again. Slice 2 finished locally (16,273 unit tests, types, lint and format green) and is draft PR #1271.
- 21:05 WIB: #1270 merged after its DEV proof. #52's staff routes built, draft PR #1272. #1271: every suite green, its empty Worker coverage found and corrected. A deployment record's email kept out of the public logs (the scratch run was cancelled before it started).
- 21:39 WIB: #1271 merged (871dc832) after its DEV proof; the rollback's commands proven on DEV; every Worker's settings compared before and after, all the same. #52's PR #1272 green, its DEV proof queued. Cleared here.
- 21:53 WIB: resumed by the watcher. Develop's deploy of 871dc832 was red: cause found and measured (miniflare drops the response it copies, undici cancels its body on collection), #1273 filed P0, PR #1274 open. #1272 all green, its DEV proof running. Next: #300.
- 22:13 WIB: #1272 merged (3b396b6b) after its DEV proof. #300 built and pushed as PR #1275 (16,401 unit tests green here).
- 22:42 WIB: resumed by the watcher. #1274 merged (01581158). #1275's red run explained and corrected. #107 started: PR #1276; #1277 filed for the content it waits on.
- 23:06 WIB: #1275 merged; #1273 shut with evidence. #107 finished, PR #1276 in CI. #300's untested criterion found and covered, PR #1278. #1072 parked for Shyden, ShyDesk told.
- 23:49 WIB: #1278 merged, #300 shut. #1279 found, filed P0 and merged. #125 started, PR #1281.
- 2026-12-20 00:04 WIB: #1276 merged, #107 and #1279 shut. #125 wired, its PR #1281 in CI. Progress page refreshed. Cleared here.
- 00:26 WIB: resumed by the watcher. #1281 merged. #126's generator built, its screen tests written. Answered shyden.co.uk: nothing live of ours uses media.shyden.co.uk or dev-media.shyden.co.uk. Stopped by the usage limit.
- 01:30 WIB: resumed by the watcher. #125's deploy read green and commented. #126 is draft PR #1282: pictures kept, review tool shows each motif, waiting for its red shell test on CI.
- 2026-12-20 02:25 WIB: #126 green in every browser, one budget red left; #108 drafted (PR #1283). Stopped by the weekly usage limit until 2026-12-25 21:54.
