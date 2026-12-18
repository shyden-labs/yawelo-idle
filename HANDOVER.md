# Handover: Yawelo Idle

**Written:** 2026-12-19 05:40 WIB by session yawelo-idle-5e (fully auto). Checked-out branch `1219-checks` (draft PR #1253 against main, head 208a5e27, nothing uncommitted). One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim; no local job running. Outside waits: TEST deploy run 50336712379 of eb2bc946 (Shyden approved); move PR #1252's checks; Shyden's two steps on #1252. repo-template-6e's answers to step 3's three questions (#1219 comment 7844055119).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages.
2. **#423 DONE:** merged 29d15442 (PR #1248), closed with evidence (deploy-dev run 50316440121 on 731a10e8, site-smoke 48/48, privacy 8/8). develop's deploy of 29d15442 (run 50321219785) passed every job, site-smoke included.
3. **#1219 (adopt repo-template)**: the move is DONE. I removed `release-cut` from main's ruleset in Chrome (Shyden's go-ahead in chat and his passkey, 2026-12-19 ~03:20 WIB); Shyden merged #1252 himself (6e885f0c, a hook keeps promotions his); develop and main hold the same tree 9fff7937; deploy-dev from main passed (run 50356735551). **Step 3 is draft PR #1253** (`1219-checks`, head 208a5e27, pinned v0.4.3): pull-request.yml (template checks, SonarCloud, workflow-lint, Dependabot automerge, plus the browsers project job), browsers.yml (moved from ci.yml), ci.yml workflow_call only, sonarcloud.yml + check-release-cut.yml + release-cut.ts + sonar-verdict.ts + the per-repo workflow tests retired, Dependabot to main with the template calls grouped and a 7-day cooldown, husky + lint-staged replacing .githooks, actions.lock (gh actions-lock) with tag-named actions. Read its CI on 208a5e27: workflow-lint should now fail only on the parked npm-audit-daily plant step (Parked 2); verify fails on the parked coverage threshold (Parked 1); everything else was green on 52feafdf. Do NOT merge before step 4 (Shyden: repo-setup.ts with the new checks, default branch main, delete develop). Tell repo-template's session (its name changed overnight; I couldn't tell which) that #1253 is open. **Not tonight:** `test:coverage` writing `coverage/lcov.info` for the unit bucket (parked, below).
4. **#1244 (P0): cause NAMED** (comment 7854391776): the first case's warm-up CPU (108-133 ms against 30-77 ms; GC 0 ms inside every case in 4 probed full runs) times CPU contention on the shared laptop (wall about twice CPU under load). Next: AC2's fix (recommended: lighten each case so warm-up times contention stays under 500 ms; a beforeAll warm-up only moves the cost), then AC3's after figure. The probe branch was local and is deleted.
4. **Dependabot:** #1229, #1230 left (update-branch, green, merge one at a time), but never during a DEV proof. stash@{0} (from #1231's branch, now merged) is left.
5. **#1250 (P0, 2 pts):** the Edge install steps in deploy-dev.yml (line 345) and ci.yml (line 288) try a download once; add the in-step retry (global download exception). May fold into #1219's step 7 if those workflows are replaced first.
6. **#1244 (P0):** AC1 met (comment 7841920980). AC3 baseline recorded (comment 7841995115). Next: per-case CPU time and GC inside the AC5 group, then name the cause (spikes hit later cases too: 221 and 465 ms in runs 7 and 8).

## Parked for Shyden

1. **#1219 coverage threshold (asked 2026-12-19 03:35 WIB).** The template's checks measure coverage over the unit bucket only (`test:coverage` writing `coverage/lcov.info`), with the workerd Worker suites and integration in `test:integration`, which has no coverage gate. Yawelo's one threshold (statements 94, branches 83) was set over every suite joined. Measured: the unit suite alone is 86.69% / 77.90% (#1219 comment 7846463668); with guards, properties and pacing joined: not yet measured. Options: A) keep 94 / 83 over the unit bucket and add tests until it passes (step 3 waits; weeks of tests, guessed); B) reset the threshold to the unit bucket's measured figure, rounded down, raising it as coverage grows (the template's own way, repo-template#327); C) keep the old joined measure as an extra project check beside the template's. Industry standard: one coverage gate over the unit suite, set from a measured baseline and ratcheted up (Google's "Code Coverage Best Practices", 2020: no fixed number, ratchet). Recommendation: B, from the joined unit-bucket figure once measured.

2. **#1219 npm-audit-daily's planted package (asked 2026-12-19 05:08 WIB).** zizmor (the template's workflow-lint, on PR #1253) flags `.github/workflows/npm-audit-daily.yml`'s dispatch-only step "Plant a vulnerable package", which runs `npm install --package-lock-only` of a package named at dispatch, to prove the daily audit reports a problem: "ad-hoc installation of packages: installs a package outside of a lockfile". workflow-lint fails on it, so #1253 can't go green while it stays. Options: A) remove the plant step and its input; the audit's alarm is then proven by its tests alone; B) keep it, and move the whole job into the template's daily.yml (guide step 4/6) first, deciding the plant there; C) rewrite the plant to edit the lockfile without npm install (still a package outside review, likely still flagged). Industry standard: zizmor's ad-hoc-install audit asks for every package to come from the lockfile; GitHub's own advice is to test an alarm without changing what CI installs. Recommendation: A.

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 21:59 WIB.

## Night log (2026-12-19)

- ~03:20 WIB: `release-cut` removed from main's ruleset (Chrome, Shyden's passkey). Shyden merged #1252 (6e885f0c). develop and main: same tree 9fff7937. deploy-dev from main green (50356735551). Release branch deleted.
- ~03:30 WIB: step 3 started on `1219-checks` from main, pinned v0.4.3.
- ~03:45 WIB: step 3 commit 6c1180bd on `1219-checks` (local): pull-request.yml at v0.4.3 with the browsers project job, browsers.yml, ci.yml workflow_call only, Dependabot to main with the template calls grouped, the per-repo workflow tests removed. Then removed sonarcloud.yml, check-release-cut.yml, scripts release-cut.ts and sonar-verdict.ts and their tests, required-checks.test.ts and the workflow-honesty helper (uncommitted, unit suite running). Next: husky + lint-staged replacing `.githooks` (and its two tests), `gh actions-lock`, push, open the checks PR against main.
- ~04:16 WIB: step 3 committed in four commits (6c1180bd, d08661e5, d1258d5a, dd4c4709), unit 15115 passed, typecheck clean, pushed; draft PR #1253 against main.
- ~04:29 WIB: #1253's first CI: dependency-review, integration, pr-title, browsers, board-orphans green; workflow-lint flagged 3 (board token scope, deploy-test cache, an SC2016 quote), fixed red-first in 52feafdf and pushed; verify failed on the joined coverage gate (branches 82.5% < 83, added to the parked question, #1219 comment 7853842765). #1244: CPU profile evidence posted (comment 7853767020); GC about 5%, cause not yet named.
- ~05:40 WIB: zizmor's findings on #1253 fixed red-first and pushed (208a5e27): persist-credentials false on 19 checkouts, `$/` for in-repo calls, helpers taught `$/`; the npm-audit-daily plant step parked (Parked 2). #1244 cause named from 4 probed full runs. Clear point: handover ready, loop stopped, watcher marked ready.

