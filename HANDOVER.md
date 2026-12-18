# Handover: Yawelo Idle

**Written:** 2026-12-18 22:00 WIB by session yawelo-idle-5e (fully auto). Checked-out branch `1219-main-safe` (draft PR #1251). One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim; no local job running. Outside waits: PR #1251's CI on 5a22ac0f; develop's deploy of 29d15442 (#423's merge, its site-smoke re-runs the privacy tests on develop); repo-template-6e's answers to step 3's three questions (#1219 comment 7844055119).

Shyden's answers (2026-12-18): the CI pause is **lifted**. Production's admin bypass is **off**. He removes `~/.claude/allow-non-p0-defect-once` himself. #423's AC5 moved to #344. He chose to re-run the Edge-stalled site-smoke (the download exception). **Adopt repo-template v0.4.0 now** (his ruling relayed by repo-template-6e: calls pinned to `9573592ac27c7bb31c3b3869ba1a85e7a5577e07 # v0.4.0`, scripts from the template-root action, nothing copied); I promised repo-template-6e the checks PR open by 2026-12-19 and word as each PR merges.

## Rule for DEV proofs (learned today)

From dispatching a branch's deploy-dev until its site-smoke finishes, merge NOTHING into develop: develop's deploy replaces DEV and site-smoke tests the wrong page. A re-run of site-smoke alone does not redeploy. (Memory: feedback-no-develop-merge-during-a-dev-proof.)

## Resume steps

1. `ListAgents`; read peer messages.
2. **#423 DONE:** merged 29d15442 (PR #1248), closed with evidence (deploy-dev run 50316440121 on 731a10e8, site-smoke 48/48, privacy 8/8). Read develop's deploy of 29d15442: its site-smoke should pass the privacy tests too; if not, reopen #423 and tell Shyden.
3. **#1219 (adopt v0.4.0)**, inventory in comment 7843318891. Step 2 is PR #1251 on `1219-main-safe`: integration test read RED on CI (8 by name), unit tests red locally, code 5a22ac0f (default-branch step accepts develop or main; squash-only step `if: github.base_ref == 'develop' || github.ref_name == 'develop'`; deploy-dev push branches [develop, main]; mutation killed). When green: it is now behind develop (#1248 merged), so update-branch it, wait for green on the new head, mark ready, merge (never during a DEV proof), tell repo-template-6e. Then Shyden: remove `release-cut` from main's ruleset; move develop to main the old way. Step 3 (checks PR against main) waits on repo-template-6e's answers: where the joined coverage suites go, where the pre-merge browser suites go until step 7, and board-orphans. Template entry files fetched in the scratchpad's `tpl/` (fetch again from v0.4.0 if gone).
4. **Dependabot:** #1229, #1230 left (update-branch, green, merge one at a time), but never during a DEV proof. stash@{0} (from #1231's branch, now merged) is left.
5. **#1250 (P0, 2 pts):** the Edge install steps in deploy-dev.yml (line 345) and ci.yml (line 288) try a download once; add the in-step retry (global download exception). May fold into #1219's step 7 if those workflows are replaced first.
6. **#1244 (P0):** AC1 met (comment 7841920980). AC3 baseline recorded (comment 7841995115). Next: per-case CPU time and GC inside the AC5 group, then name the cause (spikes hit later cases too: 221 and 465 ms in runs 7 and 8).

## Parked (unchanged)

#1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main), #1249 (P3).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`. Last update 21:59 WIB.
