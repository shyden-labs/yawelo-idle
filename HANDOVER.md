# Handover: Yawelo Idle

**Written:** 2026-12-18 23:40 WIB by session yawelo-idle-5e (fully auto). Checked-out branch `develop` (eb2bc946). One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim; no local job running. Outside waits: TEST deploy run 50336712379 of eb2bc946 (Shyden approved); move PR #1252's checks; Shyden's two steps on #1252. repo-template-6e's answers to step 3's three questions (#1219 comment 7844055119).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages.
2. **#423 DONE:** merged 29d15442 (PR #1248), closed with evidence (deploy-dev run 50316440121 on 731a10e8, site-smoke 48/48, privacy 8/8). develop's deploy of 29d15442 (run 50321219785) passed every job, site-smoke included.
3. **#1219 (adopt repo-template)**, inventory in comment 7843318891. Step 2 MERGED (PR #1251, eb2bc946, develop deploy 50324340923 green). **The move:** Shyden chose the release cut with its TEST deploy: `release/2026-12-18-move-to-main` at eb2bc946, **PR #1252** into main, release-cut's (a)-(d) measured by hand in its body (merge ref f5838fd6 tree 9fff7937 = head tree). release-cut ran `startup_failure` (pull_request_target blocked). **Shyden:** remove `release-cut` from ruleset 26270384, merge #1252 by merge commit. Then check `git diff origin/develop origin/main` is empty, delete the release branch, tell repo-template-6e. **Step 3** (checks PR against main, pin **v0.4.2** = b3d8e18d0eae3eca92ee9cd85f91d7c8020c6990): repo-template-6e's answers are on #1219 (comment 7846403530): guards, properties and pacing in test:coverage if in-process and under 1 s; workerd suites in test:integration; unit-only coverage MEASURED (comment 7846463668): statements 86.69%, branches 77.90% against the threshold 94 / 83 (set over every suite joined); next measure with guards, properties and pacing joined, and if still below, the threshold is Shyden's call (repo-template-6e agrees); both browser suites stay as a project job in pull-request.yml until repo-template#379; board-orphans stays as a project job. Template entry files: fetch from the tag.
4. **Dependabot:** #1229, #1230 left (update-branch, green, merge one at a time), but never during a DEV proof. stash@{0} (from #1231's branch, now merged) is left.
5. **#1250 (P0, 2 pts):** the Edge install steps in deploy-dev.yml (line 345) and ci.yml (line 288) try a download once; add the in-step retry (global download exception). May fold into #1219's step 7 if those workflows are replaced first.
6. **#1244 (P0):** AC1 met (comment 7841920980). AC3 baseline recorded (comment 7841995115). Next: per-case CPU time and GC inside the AC5 group, then name the cause (spikes hit later cases too: 221 and 465 ms in runs 7 and 8).

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 21:59 WIB.
