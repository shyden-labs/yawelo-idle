# Handover: Yawelo Idle

**Written:** 2026-12-26 02:40 WIB (nonstop run ended). One checkout only (`git switch -c`; run `npm ci` after switching branches). No Colima, simulator or USB claim. This file lives on branch `handover/2026-12-19` (made from develop; `handover/2026-10-17-d` holds the older history and cannot be pushed any more, its lint is out of date). Outside waits: Shyden's parked steps; repo-template's next release (for #1255).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages. The /nonstop run ENDED 2026-12-26 02:40 WIB: normal rules (hands-on question, handover check, questions to Shyden). Branch in hand: `1314-dead-code` (PR #1315).
2. #111, #112, #113, #114, #116 and #117 are shut with evidence. #118 stays OPEN for AC5, which waits on #119 (measured today: 3.10 and 4.28 days against a target of 1 to 3).
3. **#1238: both slices merged**, each after a green DEV proof; it stays open (Todo) only for TEST and production at the next release. #1273 and #300 are shut with evidence. #1279 (P0, the roadmap check after a deploy) and #107 (review tool, `npm run review`) are shut too. Develop is at 60f27eb4, its deploy-dev green.
4. **#119, waits for Google's quota** (16,000 characters a day, spent; back at 15:00 WIB on 2026-12-20): branch `feat/119-england-cards` at f9ac1f24 holds its three red tests; the cards, words and the four steps to finish are in `.superpowers/sdd/119/README.md`. No other text that needs a read-back can be committed before then.
5. **#380** stays open for AC6 (#141) and AC7; Todo. #1267's deploy-dev is 50478036159 (in progress at the last look).
6. **#1219, PR #1253** (draft, `1219-checks`, dbcc635f): all green except SonarCloud, which needs the repository secret (Parked 2). develop has moved on since b1a6d2f6: merge develop in again. Once green, give Shyden the exact `repo-setup.ts` command (template guide step 5, v0.4.3). Do not merge it before that step. Run `npm ci` after switching to it.
7. **#1255** (P0, stalled Node download): waits for repo-template v0.5.0, which holds `fetch-node` (merged there); its tag waits for Shyden's word, and that session will message when it lands.
8. **Open PRs at 02:40 WIB, 2026-12-26** (develop is strict: each merge leaves the rest BEHIND, so `gh pr update-branch` one at a time, read every check by name, merge with `--match-head-commit` from a file; run `npm ci` after every `git switch`; `git fetch` before branching):
   - **#1315 (#1314, P0, branch `1314-dead-code`)**: CI red once at d0224558 (root miniflare declaration, forbidden by worker-runtime.test.ts), fixed at 5d262f16 (local lint, typecheck, unit 16,740 pass), CI running; merge on green, then shut #1314 (evidence already commented). **Dependabot, green but BEHIND:** #1296 MERGED 02:0x (65db6d08). #1308 updated 02:05, CI running. Then #1302, #1299, #1300 (fixed by me), #1292, #1301, #1298, #1297, #1295. #1299 (svelte) and the root's new fast-check/svelte declarations: check ranges after each merge. Local branches `dep-1299`, `dep-1300`, `dep-1302`, `dep-1308`: delete once merged (log each proof in `.superpowers/sdd/deleted-branches.txt`). #1309 SHUT 02:3x (AC3 from #1312's ten runs).
   - Merged today: #1293, #1304 (#1303 shut), **#1307** (#1306: DEV read "runs no cron" for sync, web and site, commented; open for TEST and PROD at the release), **#1311** (3a1ffefb; #1309 Todo, blocked by #1312). Then 2026-12-26: **#1282** (be55f1d3; #126 DEV evidence commented, #126 stays open, Todo, blocked by #125: its site criteria wait on parked 7), **#1283** (92908257; #108 shut with evidence), **#1313** (a7e14f9e; #1312 shut: 5 workers on 2 performance cores, now `maxWorkers` from `scripts/unit-workers.ts`; full local unit run about 46 to 51 s).
   - **Unit runs on this laptop:** keep `.superpowers/sdd/1312/watch.sh <log> <stopfile>` running beside each (its own background call), so a returning timeout comes with its load and memory; reopen #1312 with that log if one does.
   - **Stash:** stash@{0} is the live handover copy from fix/1312 (same as `.superpowers/sdd/handover-live.md`), safe to leave; stash@{1} (from #1231's merged branch) is left alone.
     **Progress page** refreshed 2026-12-26 00:40 WIB (66 past updates).
     **Drafted aside:** #115's seven opening lines, `.superpowers/sdd/115/beats-en.md` (needs Google read-back; quota back each day at 15:00 WIB).
     **Clean-up** (claimed `~global` 2026-12-25): done B3, B4, D1, D2, D3 (22 Actions caches of closed PRs and deleted branches removed, 3,203 MB; 7,678 MB left of 10 GB), memories (one new, one corrected). Not done: A, B1 rest, C; D4 partly (2026-12-26: no open issue has every box ticked; duplicates not yet checked). Record the pass in `~/.claude/global-rules/reference/reference-cleanup.md`'s pass log, then `~/.claude/scripts/cleanup-done.sh yawelo-idle '~global'`.
     **Next:** #1315, the Dependabot queue above, then `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"` and `node .superpowers/sdd/ready.ts` (#127, #288). #956: shut only after a green daily run.
9. Waiting on others: #425 (Shyden's dashboard steps), #1158 and #971 (a failing run to measure), #1149 (first device code).

Tools kept in `.superpowers/sdd/112/`: `build-words.mjs` (Indonesian) and `build-en.mjs` (English) add drafted words with their evidence, `sort.mjs` orders by level, `camen.mjs` checks Cambridge, `rbin.mjs` lists lines not yet read back, `pace.ts` and `pace2.ts` play the real course. `.superpowers/sdd/board-status.sh "<status>" <issue>...` moves tickets. The real courses are `packages/content/courses/{en-id,id-en}.json`. The shared test lock is busy, so batch test runs. stash@{1} (from #1231's merged branch) is left alone.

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

9. **`in-progress-needs-a-branch.py` cannot see a Status move made inside a script file** (2026-12-26: `.superpowers/sdd/board-status.sh` moved #1314 to In Progress before its push; #1308's board-orphans went red). This project's helper now refuses In Progress unless an open PR names the issue (refusal and allow both measured). Other projects' helpers may do the same. Options: leave each project to guard its own helper (recommended: no new global mechanism, value test), or extend the hook to read scripts a command runs. No industry standard covers it.

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 2026-12-26 00:40 WIB (66 past updates in the toggle), the first clear point of 2026-12-26.

## Night log

Older lines: `.superpowers/sdd/night-log.md`.

- 2026-12-25 22:28 WIB: #126's budget fixed and pushed; #108's server pushed; #1303 filed (P0) and fixed, PR #1304; the domutils audit (#1284 to #1289, added to the board at P0) fixed, PR #1305.
- 2026-12-25 22:48 WIB: #1305 merged, six audit tickets shut. #1306 found (cf leaves crons; the #1188 test was lost in #1238), filed P0, built: PR #1307. Progress page refreshed. Cleared here.
- 2026-12-26 00:05 WIB: #1304 and #1293 merged, #1303 shut. Fixed and pushed: #1307 (script list, Sonar coverage), #1283 (locator, open redirect, regex), #1282 (Sonar x2), Dependabot #1296 (fast-check 5, proven in CI by scratch #1310), #1308, #1302, #1299, #1300. Filed #1309 (P0).
- 2026-12-26 00:45 WIB: #1307 merged (P0 #1306; DEV deploy read pending). #1309 fixed in PR #1311; #1312 filed (P0). Progress page refreshed.
- 2026-12-26 00:55 WIB: #1306's DEV cron read commented; #1311 merged (#1309 Todo, blocked by #1312); #1312 AC1 measured and commented; 3.2 GB of stale CI caches removed. Clear point.
- 2026-12-26 01:05 WIB: resumed by the watcher; #1282 merged (be55f1d3); #1283 merged develop locally; #1312 sampler built, run 1 16,528 passed (wall 35 s, slowest 392 ms).
- 2026-12-26 01:36 WIB: #1283 merged (92908257); #126 DEV evidence commented, left open blocked by #125; #1312 cause measured (efficiency cores), fix in PR #1313 (draft), AC3 runs started.
- 2026-12-26 01:55 WIB: #1313 merged (a7e14f9e), #1312 shut (AC3: 10 of 10 runs clean at load 3.0 to 6.7; heavy load not reached, stated); #108 shut with evidence. Clear point.
- 2026-12-26 02:11 WIB: resumed by the watcher; #1296 merged (65db6d08); #1308 updated, CI running. Clean-up: B1 (index matches 122 files), B3, B4 (5 shut tickets' scratch, 780 KB) and D4 duplicates (none) done. #1314 filed P0 (10 imports undeclared, dead code; knip) and built on `1314-dead-code`: import-x lint rule, declarations, 66 unused exports and two dependencies removed; local checks running.
- 2026-12-26 02:40 WIB: #1309 shut; #1306 to Todo; #1315 red once then fixed (5d262f16); #1308 board-orphans red from my early In Progress on #1314 (helper now refuses; parked 9). Shyden ended /nonstop; report sent to the stopping session.
