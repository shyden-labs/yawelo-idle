# Handover: Yawelo Idle

**Written:** 2026-12-18 21:33 WIB by session yawelo-idle-5e (fully auto). Checked-out branch `1219-main-safe` (draft PR #1251). One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim; no local job running. Outside waits: deploy-dev run 50316440121 on #1248's head 731a10e8 (#423's proof); PR #1251's CI.

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages.
2. **#423 (PR #1248, head 731a10e8 = cb99bd5a + develop):** read run 50316440121: check no other deploy-dev finished between its deploy job and its site-smoke (`gh run list --workflow deploy-dev.yml`), then both privacy tests must pass on chromium, firefox, webkit, msedge. If green: read every #1248 check on 731a10e8 by name (SonarCloud passed on cb99bd5a), mark ready, squash-merge (`--match-head-commit` from a file), close #423 with `close-423.md` in the scratchpad (rewrite if gone: AC1/AC4 site-smoke, AC2 sources in #423 comment 7450163287, AC3 dropped, AC5 to #344, #1249 filed), delete the branch. Earlier: bd388fcf passed site-smoke 48/48 (run 50298573143); cb99bd5a's runs were spoiled by an Edge stall and then by develop's deploys.
3. **#1219 (adopt v0.4.0), step 2 on `1219-main-safe`, PR #1251:** ad4d4ad5 (pushed) = the integration test alone (`tests/integration/ci-fast-path.test.ts`: default-branch step "The default branch is develop or main" passes for develop and main). Read it RED by name on #1251's CI. Then `git stash pop` (stash@{0} "1219 unit tests": `tests/unit/ci-fast-path.test.ts`, 6 red locally: the step name, squash-only `if: github.base_ref == 'develop' || github.ref_name == 'develop'`, deploy-dev `push.branches: [develop, main]`), commit, push, read red. Then the code in `.github/workflows/ci.yml` (rename and widen the step; message "not develop or main … gate (#460, #1219)"; add the `if`) and `deploy-dev.yml` (branches). Inventory for all steps: #1219 comment 7843318891. After it merges, Shyden: remove `release-cut` from main's ruleset, move develop to main the old way. Then step 3, the checks PR against main.
4. **Dependabot:** #1229, #1230 left (update-branch, green, merge one at a time), but never during a DEV proof. stash@{1} (from #1231's branch, now merged) is left.
5. **#1250 (P0, 2 pts):** the Edge install steps in deploy-dev.yml (line 345) and ci.yml (line 288) try a download once; add the in-step retry (global download exception). May fold into #1219's step 7 if those workflows are replaced first.
6. **#1244 (P0):** AC1 met (comment 7841920980). AC3 baseline recorded (comment 7841995115). Next: per-case CPU time and GC inside the AC5 group, then name the cause (spikes hit later cases too: 221 and 465 ms in runs 7 and 8).

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 20:25 WIB.
