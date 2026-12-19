# Handover: Yawelo Idle

**Written:** 2026-12-19 18:02 WIB (nonstop run). One checkout only (`git switch -c`; `1219-checks` and develop have different lockfiles, so run `npm ci` after switching between them). No Colima, simulator or USB claim. This file lives on branch `handover/2026-12-19` (made from develop; `handover/2026-10-17-d` holds the older history and cannot be pushed any more, its lint is out of date). Outside waits: Shyden's parked steps; repo-template's next release (for #1255).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages. **The /nonstop run is on** (`~/.claude/skills/nonstop/SKILL.md`): register, then the loop.
2. **PR #1268** (branch `feat/118-england-words-2`, 1ee91d35): both courses' 150 words (#112, #113, #117, #118). At the last look build-and-test, coverage and sonarcloud were still running, the rest green. When every check is green, merge with `--match-head-commit`. Then, once develop's deploy-dev is green: shut #112 and #117 (PR text is the evidence), and #111 and #116 (their AC3 and AC5 are met by it: first sail 43 and 51 minutes; read their ACs once more, AC2's reading is on the tickets). Set #118 back to Todo: it stays OPEN for AC5, which waits on #119.
3. **#114, built and committed, NOT pushed:** branch `feat/114-jawa-cards` at 15acc0f1, on top of #1268. Twelve cards, 36 words, 1180 content tests green. After #1268 merges: merge develop in (a squash, so take this branch's side in `packages/content`), run the whole unit suite, push, open the pull request (Refs #113, #114), move #114 to In Progress. Its text must say: first sail 43 min, then 2.1, 2.4 and 2.6 days for the Casual Learner on the real course, so #113 AC5 is met and #113 shuts with it; four facts were reworded because Google read them back wrongly ("neighbours" as neighbouring countries, "cracker" as a firework).
4. **#119, waits for Google's quota** (16,000 characters a day, spent; back at 15:00 WIB on 2026-12-20): branch `feat/119-england-cards` at f9ac1f24 holds its three red tests; the cards, words and the four steps to finish are in `.superpowers/sdd/119/README.md`. No other text that needs a read-back can be committed before then.
5. **#380** stays open for AC6 (#141) and AC7; Todo. #1267's deploy-dev is 50478036159 (in progress at the last look).
6. **#1219, PR #1253** (draft, `1219-checks`, dbcc635f): all green except SonarCloud, which needs the repository secret (Parked 2). develop has moved on since b1a6d2f6: merge develop in again. Once green, give Shyden the exact `repo-setup.ts` command (template guide step 5, v0.4.3). Do not merge it before that step. Run `npm ci` after switching to it.
7. **#1255** (P0, stalled Node download): waits for a repo-template release holding its `fetch-node` action (shyden-labs/repo-template#419).
8. **Next new work** (no Google needed): #107 (review tool, M2, 5 points), then #288 (audio intake) or #52 (reports endpoint). `board-next.ts` names #425, which waits on Shyden. #956: the daily check is still red for the failed css-what update of 2026-12-15 alone; every npm update since passed, so it should turn green by itself about 2026-12-23. Do not shut it before a green run.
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
3. Steps only he can do: `repo-setup.ts` for Yawelo once #1253 is green (tell him the exact command then); one sign-in to dev.yaweloidle.com in each of Safari, Firefox and Edge (#1078); the billing page read and Web Analytics switch (#425).

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 2026-12-19 15:30 WIB (61 past updates in the toggle).

## Night log (2026-12-19)

- ~03:20 WIB: `release-cut` removed from main's ruleset (Chrome, Shyden's passkey). Shyden merged #1252 (6e885f0c). develop and main: same tree 9fff7937. deploy-dev from main green (50356735551). Release branch deleted.
- ~03:30 WIB: step 3 started on `1219-checks` from main, pinned v0.4.3.
- ~03:45 WIB: step 3 commit 6c1180bd on `1219-checks` (local): pull-request.yml at v0.4.3 with the browsers project job, browsers.yml, ci.yml workflow_call only, Dependabot to main with the template calls grouped, the per-repo workflow tests removed. Then removed sonarcloud.yml, check-release-cut.yml, scripts release-cut.ts and sonar-verdict.ts and their tests, required-checks.test.ts and the workflow-honesty helper (uncommitted, unit suite running). Next: husky + lint-staged replacing `.githooks` (and its two tests), `gh actions-lock`, push, open the checks PR against main.
- ~04:16 WIB: step 3 committed in four commits (6c1180bd, d08661e5, d1258d5a, dd4c4709), unit 15115 passed, typecheck clean, pushed; draft PR #1253 against main.
- ~04:29 WIB: #1253's first CI: dependency-review, integration, pr-title, browsers, board-orphans green; workflow-lint flagged 3 (board token scope, deploy-test cache, an SC2016 quote), fixed red-first in 52feafdf and pushed; verify failed on the joined coverage gate (branches 82.5% < 83, added to the parked question, #1219 comment 7853842765). #1244: CPU profile evidence posted (comment 7853767020); GC about 5%, cause not yet named.
- ~05:40 WIB: zizmor's findings on #1253 fixed red-first and pushed (208a5e27): persist-credentials false on 19 checkouts, `$/` for in-repo calls, helpers taught `$/`; the npm-audit-daily plant step parked (Parked 2). #1244 cause named from 4 probed full runs. Clear point: handover ready, loop stopped, watcher marked ready.
- 06:54 WIB: #1253's CI on 208a5e27 read: only the two parked failures, plus the Node stall above. #1244 done: PR #1254 merged (73571922), evidence posted, ticket shut. #1255 filed. #1250 built: PR #1256, proof PR #1257. repo-template told that #1253 is open.
- ~07:15 WIB: #1250's retry proven on CI; #1256's red (script-load list) corrected.
- ~10:15 WIB: resumed after a usage limit. #1256 failed SonarCloud (new code 57% covered, two style findings): corrected, with an integration test.
- 11:40 WIB: #1250 finished (merged 5c19a26c, DEV deploy green). develop merged into `1219-checks` and pushed (b0dcdede). Evidence posted on #1224, #1120, #971, #1158. ShyDesk says its support form now follows the page's `lang` (its dev only; shyden-labs/shydesk#309); nothing asked of us.
- 11:51 WIB: resumed by the watcher. Shut with evidence: #1234, #1235, #1236 (audit run 50246066996 green, 0 vulnerabilities on 5c19a26c) and #1093 (Sonar: roadmap.ts 28 of 28 new lines covered on PR #1088). #956 stays open until a dependabot-daily run passes (the failing css-what run is 49457217043, patched by the override). #1253 on b0dcdede: workflow-lint and verify fail, the two parked causes expected, verify's log not re-read yet. #1229 (svelte) CI running on 0ab379c2; #1230 next (its merge also meets #1220: the lockfile then holds wrangler 4.173.1). Now: the one Sonar smell on develop (S7780, apps/site/src/roadmap/carried.ts:12), then #830 AC3 (reference-live-roadmap.md measured figures, tell repo-template and ShyTalk).
- 12:24 WIB: #1229 (15fee4f1) and #1230 (f481ba12) merged. #1253's two failures confirmed as the two parked causes only; the joined branch coverage is 34 branches short of 83% (option D added to parked question 1 on #1219). #830 AC3's first half done (global roadmap reference has the measured figures); telling the other sessions waits on #759, now linked as its blocker. #1259 filed: DEV moves behind Cloudflare Access with the template's front door; #1121 waits on it. #462 built: PR #1261. Next work after the merges: #922 or #110 (M2), both P3.
- 12:46 WIB: **the night is over** (/goodmorning, relayed by the repo-template session); loop stopped, night report and the five parked questions sent to it. #1260 merged (b17d32b2); SonarCloud on develop has 0 open findings. develop's deploy-dev 50448720824 still had its two smoke jobs queued at 12:46. The progress page has not been refreshed since 2026-12-18 21:59 WIB.
- 14:06 WIB: #1261 and #1262 merged. `1219-checks` pushed at c779d01a; its CI should now have neither parked failure. A fifth #971 timeout found and its cause removed (the coverage instrumenter's first use, ecdfcd0f). The repo-template session says a /nonstop run is coming: wait for its message before following it.
- 14:33 WIB: **the /nonstop run is on** (registered; follow ~/.claude/skills/nonstop/SKILL.md). Stopped here by the usage limit. #462 shut with evidence. `1219-checks` is at dbcc635f, develop's b1a6d2f6 merged in: coverage passes (91.5 / 80.7 against 91 / 80), and scripts/coverage.ts now writes coverage/lcov.info, every suite's report in one, because the template's Codecov and SonarCloud jobs read only that file. NEXT: (1) read #1253's CI on dbcc635f, the Codecov upload and SonarCloud included; when all green, give Shyden the exact repo-setup.ts command (template guide step 5, v0.4.3). (2) #922: develop's deploy-dev 50457947568 on b1a6d2f6 had its two smoke jobs running; when green, shut #922 with that evidence. (3) #110: source notes are on the ticket; name its branch with a slash before the number (such as feat/110-motif-records), since the board check counts only that form or an open PR. (4) the progress page is due a refresh.
- 15:15 WIB: resumed by the watcher. #922 shut with evidence (deploy-dev 50457947568 green). #1253 on dbcc635f: all green except SonarCloud, which lacks the repository secret (Parked 2). Next: #110 on branch feat/110-motif-records from develop.
- 15:35 WIB: #110 built on feat/110-motif-records (75a97844), PR #1263 into develop, CI running. When green: squash-merge it with `--match-head-commit`, read develop's deploy-dev, then shut #110 (evidence: the PR text and `packages/content/test/{motifs,courses}.test.ts`). Progress page refreshed. Next: #111 (en-id region 1 destinations and Encounters, in `packages/content/courses/en-id.json`).
- 16:15 WIB: #110 merged (1dd0edae, PR #1263); shut it once develop's deploy-dev 50467361562 is green. #111 is PR #1264 (04589a8a, feat/111-jawa-encounters): merge when green, but keep #111 OPEN (its AC3 and AC5 wait for the words, #112 and #113), and set it back to Todo. Next: #116 (England, the mirror of #111) on feat/116-england-encounters, stacked on #1264. The shared test lock is busy: a run can wait 15 minutes, so batch the runs.
- 16:40 WIB: #110 shut with evidence (deploy-dev 50467361562 green). #1264 merged (0dc06eef). #116 is PR #1265.
- 16:56 WIB: resumed by the watcher. #1265 merged (d84c28af). #105 built, its PR is open. Next: #380 AC1 to AC5.
- 17:18 WIB: develop's deploy-dev for d84c28af green. #105 is PR #1266, #380 is PR #1267, #112 is built (c2fbc047, not pushed). Next: #117.
- 17:33 WIB: #1266 merged (1e43866b). #1267 pushed again at b8043edc. #117 built (1855eb85), #113 drafted. Cleared here.
- 17:54 WIB: #1267 merged (76aa0931). #105 shut with evidence. #113 and #118 built, PR #1268 holds all four word tickets. Measured why later destinations come too slowly in the real courses: no culture cards yet. Blocker links turned round (#113 waits on #114, #118 on #119). #114 is being drafted.
- 18:02 WIB: #114 built (15acc0f1, not pushed); pacing on the real Jawa course is inside its target. #119 drafted, parked on Google's daily quota. Dependabot's daily check read: one old failure, nothing new.
