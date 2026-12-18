# Handover: Yawelo Idle

**Written:** 2026-12-18 15:15 WIB by session yawelo-idle-5e (fully auto). Branch `handover/2026-10-17-d`. One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim; no local job running, so none is DEAD. Outside waits: none of ours in CI.

Shyden's answers (2026-12-18): start #1237 after #1233, at Node 26.15.1 (done). He is adding the production `v*` Tag rule (not there at 14:21: only `branch main`). He chose to file the README card (#1242) and the commit-stamp ticket (#1241, filed, P5). The svgo follow-up goes in at P4 once he creates `~/.claude/allow-non-p0-defect-once` (not there at 14:21).

## Done this session

- **#1233 css-what**: merged 54141d89 (PR #1243), every check passed by name. Still open, for AC4 only: the follow-up ticket. Status Todo.
- **#1237 Node 26.15.1**: merged 39bb79c0 (PR #1245), closed with evidence (CI run 50240699264 printed v26.15.1). Dependabot #1239 closed as superseded.
- Filed #1241 (P5), #1242 (P2), and **#1244 (P0, 3 pts)**: rate-memo "the words held" timed out at 1024 ms in one full unit run, a repeat of #930. Measurements are in the ticket.
- Clean-up: deleted 3 Dependabot branches whose PRs were closed; memory checked (119 files, no backups, no dead links); no worktrees. Recorded with `cleanup-done.sh` (2026-12-18).
- #956: commented that the red dailies since 12-15 are the css-what security update; they should clear after #1233.
- Told the other projects about Node 26.15.1. Each has its own ticket: repo-template#381/#382 (will report with its release tag), hands-on#266, playwright-devices#150 (ETA 12-19), ShyTalk#653, steadyhand#646/#647, shyden.co.uk#1442 (PR #1443), shydesk#397 (PR #398).
- repo-template#361: projects will call the template's workflows at a tag. Yawelo's switch (#1219) hasn't started; repo-template-6e sends the steps.

## Resume steps

1. `ListAgents`; read peer messages. Re-check the Tag rule (`gh api repos/shyden-labs/yawelo-idle/environments/production/deployment-branch-policies`) and the consent file.
2. **#1224**: PR #1232 merged (905819c3). AC4 met 15:05 WIB: Shyden said "you do it" and the `v*` Tag rule was added in Chrome; the read-back lists `branch main` and `tag v*`. Only AC5 is left (after the next merge to main). Note: production has "Allow administrators to bypass configured protection rules" ticked; raise it with Shyden.
3. **#1242**: closed, merged 62694bd4 (PR #1246); hands-on-a7 told.
4. Once the consent file exists, file the svgo follow-up (P4, 1 pt, blocked by nothing once #1233 closes): story JSON in the #1233 comment thread's wording, then close #1233.
5. This Mac's Node moved to 26.15.1 at Shyden's word (15:00 WIB): official darwin-arm64 build, SHA-256 checked against SHASUMS256.txt (no GPG on the Mac), `current` -> v26.15.1, globals appium 3.4.2 and cf 1.1.0 reinstalled. v26.15.0 is kept as the fallback.
6. Dependabot PRs (#1225, #1227, #1229, #1230, #1231, #1240) rebased onto develop. #1231 (noble/hashes) fails only on THIRD-PARTY-NOTICES.md, which needs `npm run notices`. They are parked under the CI pause unless Shyden says otherwise.
7. #1219 (develop-to-main move): `release-cut`, a required check on main, runs on pull_request_target, which GitHub now blocks. Steps are in the #1219 comment (repo-template#384).
8. Otherwise, while the CI pause holds, only answer messages. Next by board: #423, then #1244 (P0).

## Parked (unchanged)

#423 privacy notice (P0, draft PR #1221, open splitAround section at `apps/site/src/split-around.ts`), #1219 release process (blocked by shyden.co.uk#1419), #1220, #1222, #1186, #1223 (Workers Free rework), #1190 and the ACs parked for Shyden, #992/#993 (playwright-devices#7, #16).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`.
