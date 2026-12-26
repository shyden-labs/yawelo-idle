# Handover: Yawelo Idle

**Written:** 2026-12-26 20:13 WIB (nonstop run, restarted 07:48). One checkout only (`git switch -c`; run `npm ci` after switching branches). No Colima, simulator or USB claim. This file lives on branch `handover/2026-12-19` (made from develop; `handover/2026-10-17-d` holds the older history and cannot be pushed any more, its lint is out of date). Outside waits: Shyden's parked steps; repo-template's next release (for #1255).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages. **The /nonstop run is on** (since 2026-12-26 07:48 WIB, `~/.claude/skills/nonstop/SKILL.md`): register, then the loop. **#1333 (P0, In Progress):** cause measured and commented (process CPU counted V8's background threads). Fix PR #1335 (`1333-blob-cost`, threadCpuUsage, budget mutation red). AC2 (amended on the ticket): 10 coverage runs green on #1335's head, re-running its coverage job for measurement; then merge, shut #1333 with evidence. Close scratch PR #1334 (`1333-measure`) unmerged and delete it (done: closed, tag `evidence/1333-measure`; samples in `.superpowers/sdd/966/cpu-samples.txt`). AC2 runs: `.superpowers/sdd/966/ac2-runs.txt` (a background sampler re-running #1335's coverage job; it dies with this session: if `done` is missing, re-run `gh run rerun <run> --job <coverage job>` one at a time until 10 green).

**#966: merged** (PR #1331, squash 628ed769, all green on a6a42c27, SonarCloud 0); DEV crawler read done (run 51951508417: 10 pages, 12 tags each); commented; Todo for AC3's production read and AC4 at the release. Scratch branches deleted, tags `evidence/966-harness-red`, `evidence/966-capture`, `evidence/1333-measure`.
2. #111, #112, #113, #114, #116 and #117 are shut with evidence. #118 stays OPEN for AC5, which waits on #119 (measured today: 3.10 and 4.28 days against a target of 1 to 3).
3. **#1238: both slices merged**, each after a green DEV proof; it stays open (Todo) only for TEST and production at the next release. #1273 and #300 are shut with evidence. #1279 (P0, the roadmap check after a deploy) and #107 (review tool, `npm run review`) are shut too. Develop is at 60f27eb4, its deploy-dev green.
4. **#119: shut** with evidence (PR #1319, cda58c3b; DEV deploy 51887356484 green). Its announce story is #1320 (P3, covers #114 too; copy needs Shyden's approval first). #118 AC5 waits on #121 (id-en casual gap 3.08 days).
5. **#380** stays open for AC6 (#141) and AC7; Todo. #1267's deploy-dev is 50478036159 (in progress at the last look).
6. **#1321 and #956: shut** with evidence (PR #1322, 2aa16cd1; dependabot-daily run 51894078883 on develop green while the old domutils failure is still in its window).
7. **#1219, PR #1253** (draft, `1219-checks`, dbcc635f): all green except SonarCloud, which needs the repository secret (Parked 2; still 0 repository secrets at 10:40 on 12-26). develop has moved on since b1a6d2f6: merging it in gives 22 conflicted files (13 workflows, package files, coverage, tests). Do that merge only once SONAR_TOKEN is set and repo-template#469 has shipped, because the template's next release means re-pinning anyway (attempted and aborted 12-26 10:40). Once green, give Shyden the exact `repo-setup.ts` command (template guide step 5, v0.4.3). Do not merge it before that step. Run `npm ci` after switching to it.
8. **#125 and #126 settled:** #126's Blocked-by #125 was removed 2026-12-26; closing #126 is parked question 10.
9. **Open PRs at 08:22 WIB, 2026-12-26** (develop strict at 26afe251: each merge leaves the rest BEHIND, so `gh pr update-branch` one at a time, read every check by name, merge with `--match-head-commit` from a file; `npm ci` after every `git switch`; `git fetch` before branching):
   - **Merged this morning:** #1315 (44ca6f80, #1314 shut), #1316 (caf4b9eb, #1255 shut), #1308 (26afe251; merged develop in by hand, package.json conflicts). **Dependabot next** (12-26 10:33 WIB, develop at 9d70869a): #1302, #1299, #1300 merged; #1301 merged 11:12 (6073762d); left: #1298, #1297, #1295, #1292 (sonarqube-scan-action 9.0.0; the template takes it in repo-template#453). **12-26 11:40:** #1298 merged (46f599ee), #1295 merged (cb55e508); #1297 merged (d8356bd2); #1292 merged 12:21 (9270a123). The Dependabot queue is empty. Dependabot rebases them itself after each develop merge, so read each one's head before merging. A conflict: merge develop in locally. Log each deleted branch in `.superpowers/sdd/deleted-branches.txt`.
   - Merged today: #1293, #1304 (#1303 shut), **#1307** (#1306: DEV read "runs no cron" for sync, web and site, commented; open for TEST and PROD at the release), **#1311** (3a1ffefb; #1309 Todo, blocked by #1312). Then 2026-12-26: **#1282** (be55f1d3; #126 DEV evidence commented, #126 stays open, Todo, blocked by #125: its site criteria wait on parked 7), **#1283** (92908257; #108 shut with evidence), **#1313** (a7e14f9e; #1312 shut: 5 workers on 2 performance cores, now `maxWorkers` from `scripts/unit-workers.ts`; full local unit run about 46 to 51 s).
   - **Unit runs on this laptop:** keep `.superpowers/sdd/1312/watch.sh <log> <stopfile>` running beside each (its own background call), so a returning timeout comes with its load and memory; reopen #1312 with that log if one does.
   - **Stash:** stash@{0} is the live handover copy from fix/1312 (same as `.superpowers/sdd/handover-live.md`), safe to leave; stash@{1} (from #1231's merged branch) is left alone.
     **Progress page** refreshed 2026-12-26 00:40 WIB (66 past updates).
     **Drafted aside:** #115's seven opening lines, `.superpowers/sdd/115/beats-en.md` (needs Google read-back; quota back each day at 15:00 WIB).
     **Clean-up** (claimed `~global` 2026-12-25): done B3, B4, D1, D2, D3 (22 Actions caches of closed PRs and deleted branches removed, 3,203 MB; 7,678 MB left of 10 GB), memories (one new, one corrected). Not done: A, B1 rest; C done 2026-12-26 (#1317, PR #1318); D4 partly (2026-12-26: no open issue has every box ticked; duplicates not yet checked). Record the pass in `~/.claude/global-rules/reference/reference-cleanup.md`'s pass log, then `~/.claude/scripts/cleanup-done.sh yawelo-idle '~global'`.
     **Next:** `board-next.ts` names #425, a P0 that waits on Shyden; every P0 waits (#425/#784 his login and billing, #1166 and #1306 the release, #1224 his word, #1078 his sign-ins, #1149 device code, #1158 a failing run). Take the highest unblocked ticket below them: #1118 is blocked (#1219, repo-template#469); #126's website motifs are unblocked (the site keeps its navy and mint, #125 answered); the other M3 tickets (#129 notation, #131 unfolding, #146 save wiring) build components only until question 13 is answered.
10. Waiting on others: #425 (Shyden's dashboard steps), #1158 and #971 (a failing run to measure), #1149 (first device code).

Tools kept in `.superpowers/sdd/112/`: `build-words.mjs` (Indonesian) and `build-en.mjs` (English) add drafted words with their evidence, `sort.mjs` orders by level, `camen.mjs` checks Cambridge, `rbin.mjs` lists lines not yet read back, `pace.ts` and `pace2.ts` play the real course. `.superpowers/sdd/board-status.sh "<status>" <issue>...` moves tickets. The real courses are `packages/content/courses/{en-id,id-en}.json`. The shared test lock is busy, so batch test runs. stash@{1} (from #1231's merged branch) is left alone.

## Shyden's answers (2026-12-19, relayed by the repo-template session)

1. **#1219 coverage limit: reset to the measured figure.** Done on `1219-checks` (c779d01a): 91 statements, 80 branches, judged over unit, guards, properties and pacing (CI measured 91.4 / 80.7, run 50456239056). Integration and the Worker suites are still measured, for SonarCloud alone.
2. **#1219 planting step: removed** (same commit).
3. **#1224, one deploy-prod dispatch from main: NOT started.** A relayed yes does not approve a production workflow. Ask Shyden in this session; on his own word, tell him just before, run it ONCE, read the refusal, and cancel nothing else. If an approval request appears he will reject it.
4. **#1120: shut**, saying the rollback is untried for real.
5. **#110: keep kawung and parang**, each record stating the palace's rule and why the game may use it. Built: PR #1263.

## Shyden's answers (2026-12-26, relayed by the playwright-devices session, word for word)

- #1249 look: "Keep it, once seen" → #1249 shut. #126: "Close now" → shut. #1016: "Close as replaced" → shut (not planned).
- #127 (question 13): "DEV at /play/game/": DEV serves the game at `/play/game/`, off in TEST and PROD; AC1, AC3, AC4, AC6 unblocked. Commented.
- #115 (question 12): "Approve as drafted": next the Indonesian mirrors, read-back and the AC4 guard. Commented.
- API docs story (question 16): "File at P3": waits on Shyden's one-time consent for the defects-are-P0 hook (the hook's own refusal names the file; he makes it himself, told in chat 2026-12-26). Then drop `blockedBy` #1249 (shut) from `.superpowers/sdd/1249/api-docs-story.json` and file it with scripts/file-story.ts.

## Parked for Shyden

1. #1224's dispatch (3 above): NOT relayed; it stays for Shyden to answer in this session himself.
2. **SONAR_TOKEN for #1253: "Do it (Recommended)"** (relayed 2026-12-26 07:4x WIB by the session that started the nonstop run, word for word). It is his step: `gh secret set SONAR_TOKEN --repo shyden-labs/yawelo-idle`, pasting the token (a NEW one on sonarcloud.io if the value was not kept; leave the others alone). Not done yet as far as I know: check `gh secret list` before telling him again.
3. **#52: "Set it up (Recommended)"** (relayed 2026-12-26 07:4x WIB by the session that started the nonstop run, word for word). Needs from him: the Cloudflare Access application for the staff address (SSO with MFA, one service token) and a rate-limit rule on the dev zone for `/v1/content-reports`, or the team address and audience tag if he wants me to wire the Worker first. Build what does not need them.
4. Steps only he can do: `repo-setup.ts` for Yawelo once #1253 is green (tell him the exact command then); one sign-in to dev.yaweloidle.com in each of Safari, Firefox and Edge (#1078); the billing page read and Web Analytics switch (#425).

5. **#1273 upstream: "Report it (Recommended)"** (relayed 2026-12-26 07:4x WIB by the session that started the nonstop run, word for word). Text written: `.superpowers/sdd/upstream/miniflare-fetch-body-gc.md` (still present in miniflare 5.20261217.1). Posting is from HIS account on cloudflare/workers-sdk: give him the text; I do not post as him.

6. **#1072: ANSWERED** (relayed earlier: "Next release, with support (Recommended)"); commented on #1072.

7. **#125, the website's colours:** the ticket (2026-10-04) asks the site and the game to share one colour sheet, but the site's navy and mint were approved later (#1190 and others). Keep both as they are (recommended: nothing visible changes), or move the site to the game's indigo and gold.

8. **cf crons upstream: "Report it (Recommended)"** (relayed 2026-12-26 07:4x WIB by the session that started the nonstop run, word for word). Text: `.superpowers/sdd/upstream/cf-config-cannot-clear-crons.md` (the code is `@cloudflare/config`, which lives in cloudflare/workers-sdk `packages/config`). His account posts it.

9. **In Progress hook: "Each project guards (Recommended)"** (relayed 2026-12-26 07:4x WIB by the session that started the nonstop run, word for word). Done for Yawelo (`.superpowers/sdd/board-status.sh` refuses without an open PR). Nothing else to build.

10. ANSWERED 2026-12-26 (see Shyden's answers above).
11. **#1118 waits on repo-template:** #1253 replaces Yawelo's sonarcloud.yml with the template's, which has no Sonar scanner cache although repo-template#224 (shut) promised one. It filed shyden-labs/repo-template#469 (P0): ETA merged 2026-12-27, release v0.5.1+ on Shyden's word; it will message at the merge and the release. #1118 is blocked by #1219 (linked).

12. ANSWERED 2026-12-26 (see Shyden's answers above).

13. ANSWERED 2026-12-26 (see Shyden's answers above).
14. ANSWERED 2026-12-26 (see Shyden's answers above).
15. **#717, Healthchecks.io checks:** by the template's §4, Shyden creates three daily checks (dependabot-daily, dev-behind-develop, npm-audit-daily; email alerts, a grace period) and stores each ping address as the Actions secret `HEALTHCHECK_<JOB>_URL`. The wiring lands after #1253 (#717 now blocked by #1219). Commented on #717.
16. ANSWERED 2026-12-26 (see Shyden's answers above).
17. ANSWERED 2026-12-26 (see Shyden's answers above).

18. **#1163 AC3, the child self-assessment** (commented on #1163, 2026-12-26 15:3x): PP 17/2025 Art. 5(6)-(7) makes every operator self-assess the game's risk to children over seven aspects and report it to Komdigi with evidence and a named contact, by 27 March 2027 (Art. 49); if high risk, 13-15 year-olds may not have accounts even with consent. Options: score it first with #1327, then decide (recommended; the decree's own order, assess then mitigate), or decide now to design for a low-risk profile (e.g. no leaderboards for under-16s). Sending the report is his step either way.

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
- 2026-12-26 08:22 WIB: nonstop run restarted 07:48. #1255 built and merged (PR #1316, AC4 proven by CI run 51871763166), shut. #1315 merged, #1314 shut. #1308 merged after a hand merge of develop. Shyden's relayed answers recorded (parked list); upstream report texts written in .superpowers/sdd/upstream/; #126's Blocked-by #125 removed. Clear point.
- 2026-12-26 08:48 WIB: resumed by the watcher; #1302 merged (7a254970, Playwright 1.66.1). develop merged by hand into #1299 (svelte 5.63.0, package.json) and #1300 (astro 7.5.3, lockfile regenerated), each unit run 265 files green, no timeouts; #1299 updated after #1302, CI running; #1300 next. #1301 asked of Dependabot (`@dependabot rebase`).
- 2026-12-26 08:51 WIB: #1118 re-read: its remainder moves to repo-template with #1253 (template gap told to its session, linked blocked by #1219). #126's site criteria copied onto #335 and #337, close question parked (10). Stale runs from my own pushes cancelled to free runners; #1299 CI queued.
- 2026-12-26 09:06 WIB: clean-up C done on develop 7a254970: C1 knip re-scan, only false positives (4 new ones recorded on #1314); C2 no TODOs, no stale names; C3 deepFreeze written 5 times: #1317 filed (P2, 1 pt), built, PR #1318 (1a268bc4), unit 16,799 before and after. (A first knip scan ran on the stale handover branch by mistake; discarded.)
- 2026-12-26 09:16 WIB: #1299 merged (d7c1bc18); #1300 updated, CI running. #119 built (Google quota was free since 12-20; step 4 was stale): PR #1319, read-back table in it. build-cards.mjs had been deleted by the B4 clean-up; recovered from the transcript, now kept in sdd/119/; lesson in memory and reference-cleanup.md B4. #118 blocked by #121 (pacing on real packs: id-en 3.08-day gap).
- 2026-12-26 10:01 WIB: #1319 merged (cda58c3b). #119 DoD measured on develop: 0 draft/rejected in id-en; 48 new items (12 cards, 36 words) each with 2 sources, back-translation, audit, history, licence; drop/dup of a card red in courses.test (count tests), blank refused by the loader; restored byte for byte. deploy-dev 51887356484 queued: read it, then shut #119. #1318 updated.
- 2026-12-26 10:33 WIB: #119 shut (DEV green). #1320 filed (announce culture cards, P3, Public title set). #1318 merged (9d70869a), #1317 shut. Stray board export of mine (wrong paginate cursor) stopped; trap in gh memory. Clear point.
- 2026-12-26 10:48 WIB: resumed by the watcher. #1301 updated. #1253's develop merge was aborted (22 conflicts, waits on the secret and the template). #1321 filed (P0: a fixed domutils advisory kept the daily check red until 12-31), built red first with mutants, PR #1322. #956 commented.
- 2026-12-26 11:05 WIB: #1322 merged (2aa16cd1); AC5 measured (run 51894078883 green); #1321 and #956 shut. Clean-up pass finished and logged (`cleanup-done.sh` run). #52 re-read: nothing left to build without Shyden or #54. Next big ticket for a fresh session: #127 (i18n runtime).
- 2026-12-26 11:12 WIB: #1301 merged (6073762d, svelte-check 4.8.2). Next: #1298 (update-branch, CI, merge), then #1297, #1295, #1292. Clear point.
- 2026-12-26 11:45 WIB: resumed by the watcher 11:16. #1298 and #1295 merged. #127 started: AC2 guard on `127-i18n` (PR #1323), red first locally and on CI, scratch plant PR #1324 proved the guard red and showed 3 faults, fixed red-first; unit 16,939 green. Question 13 parked (#127's DEV home).
- 2026-12-26 12:11 WIB: #1297 merged; #1323 merged (515e2614), #127 AC2 evidence commented, #127 to Todo, branch deleted. #1292 merged 12:21 (9270a123). Clear point.

- 2026-12-26 12:40 WIB: resumed by the watcher 12:23. Triage: #126 already settled (step 8 stale). #1016 superseded by #1078's shared sign-in (measured 302 to dev-signin), parked 14. #164 and #165 wait on token routes and #166. #717 re-planned to Healthchecks.io per the template, blocked by #1219, parked 15.

- 2026-12-26 13:00 WIB: #1249 started on `1249-base-look` (draft PR #1325, c4fdea27, In Progress): unit contrast test red 25/25 locally; dev journey red run 51905470370 on scratch `1249-red-e2e` (8e516af3, journey alone on develop) in progress. Live handover is `.superpowers/sdd/handover-live.md` while on the ticket branch. Parked 16.
- 2026-12-26 13:08 WIB: #1249 red read on CI (run 51905470370: 16 new journeys failed on all four browsers, 'normal' scheme and no background; 48 others passed; evidence tag `evidence/1249-e2e-red`, scratch branch deleted). Code 8631c345 (base.css, Base imports it, Support's block moved); contrast unit 25/25, one mutation red as predicted; astro build 0 warnings. Next: full unit run, push, PR CI, then dispatch deploy-dev on `1249-base-look` and read site-smoke green; merge nothing into develop meanwhile.
- 2026-12-26 13:50 WIB: #1249 green on DEV (run 51909646117 on 0ec219ce: site-smoke 64/64, the 16 new journeys on all four browsers; the clicked support page needed a wait for load, 9/16 failed before). PR #1325 squash-merged (95ef7660); branch deleted. develop deploy-dev 51911575354 queued.
- 2026-12-26 14:13 WIB: #1249 AC3/AC4. First branch `1249-links-and-looks` (never pushed) added a permanent looks upload to deploy-dev before reading tests/unit/web-e2e-harness.test.ts, which pins site-smoke to one failure-only upload: a TDD slip, so deleted and started again. Value test: a one-off approval lands no mechanism. Fresh branch `1249-link-underline` (ad720cfb) adds only AC3's underline check. Scratch refs (never merged): `1249-ac3-red` (links lose their underline; prediction: all 16 journeys fail on the underline alone) and `1249-looks` (saves look-<page>.png and fails on purpose so site-smoke-failures uploads the looks for parked 17). Live handover here while on the ticket branch.
- 2026-12-26 14:59 WIB: AC3 mutation red as predicted (run 51914467612: 16/16 on the underline alone), looks uploaded (run 51914499625, 48 pictures, viewed: both modes as designed), green run 51917348626 (64/64). PR #1326 merged (44b7baac); #1249 Todo for AC4 only. Parked questions sent to the /nonstop questions session at 14:3x. Progress: 57% by tickets (334 of 589), ETA 2027-02-26; 1108 points left, ETA 2027-03-07, both before outside waits. Clear point.
- 2026-12-26 15:40 WIB: resumed by the watcher 15:04; develop deploy-dev green. #1163 built: official texts read (Vision OCR of the BPK scans; Komdigi decrees; EDPB, COPPA), PR #1328 open; #1327 filed (P3); AC3 parked 18.
- 2026-12-26 15:52 WIB: #1328 merged (0561e46e), #1163 to Todo for AC3; branch removed. Clear point.
- 2026-12-26 16:01 WIB: resumed by the watcher 15:5x. #129 started on `129-notation`: tests red on a stub (unit 114 red), draft PR #1329 for the properties' red on CI; #129 In Progress.
- 2026-12-26 16:30 WIB: #129 built: properties and guard read red on CI (scratch #1330), formatter + settings store + ShownNum green (unit 17,104), 15 mutants red; erasable-syntax list gained the ui properties tsconfig. PR #1329 CI running on 1ae3a542.
- 2026-12-26 17:12 WIB: PR #1329 merged (708fb87a) after SonarCloud's 3 suggestions were applied; #129 commented and Todo for its journey and axe; branch removed; develop deploy-dev green. Progress: 57% by tickets (334 of 590), ETA 2027-02-26; 1113 points left, ETA 2027-03-07. Clear point.
- 2026-12-26 17:29 WIB: resumed by the watcher 17:16. #966 (link previews) started: 30 unit tests red locally (stub), built-site tag tests added to site, prod and holding suites; draft PR #1331 for CI's red read.
- 2026-12-26 17:35 WIB: #966 unit tests red on CI; built-site tests fixed to pin tag names themselves (the stub made them pass), scratch PR #1332 reading them red. Trial screenshots: support pages show the form's load error off DEV, so non-live pages come from DEV.
- 2026-12-26 18:33 WIB: #966 code committed (tags render as pinned, none on 404). Capture fixes from scratch runs: support form needs DEV and a wait for a visible control (Turnstile, loading line); CSP refuses added styles (style object used); Linux image lacks visitor fonts, so macOS. Run 51940215750 queued.
- 2026-12-26 18:46 WIB: #966 pictures taken on macOS (run 51942467059), viewed, committed; flattened for the public-folder guard (red first); mutations red (12); unit 17,134 green; pushed 09eb1810, CI running.
- 2026-12-26 19:05 WIB: #1331 pushed 067e8a45 (guard list of the public folder). #1333 filed P0 (blob-cost CPU 789 ms in coverage), measuring on scratch PR #1334.
- 2026-12-26 19:15 WIB: #1331: SonarCloud asked for coverage of the capture script and a Set; script split into tested previewShots/takeShot (13 tests red first, 2 mutations red), unit 17,147, pushed 45856f80. Scratch `966-capture` re-runs the refactored script for real (crawler commit 91457b34 reverted for now; cherry-pick it back after the merge).
- 2026-12-26 19:23 WIB: #1331 pushed 6d12a296 (script list of #391). Scratch capture re-run with flat upload path.
- 2026-12-26 19:41 WIB: #1331 pushed a6a42c27 (captureAll tested; Sonar's 2nd round). #1333 fixed in PR #1335, cause commented; scratch capture re-run 51948698057 queued (macOS).
- 2026-12-26 20:13 WIB: #1331 merged (628ed769), #966 DEV crawler read done, to Todo. Shyden's six answers recorded: #1249, #126, #1016 shut; #127 and #115 unblocked. #1335 green, AC2 sampling.
