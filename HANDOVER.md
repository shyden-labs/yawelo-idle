# Handover: Yawelo Idle

**Written:** 2026-11-29 20:15 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 3cec8c09. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (19:10 WIB, after seeing dev.yaweloidle.com as a white page): dev = what is live plus what is about to ship. Global CLAUDE.md rule added; ticket **#1173** (P0, 3 pts, Todo, blocked by #425): dev home serves production's build (#425's coming-soon + roadmap link) + dev strip; unfinished pages only as extras; a test compares dev's pages with prod's. Measured: dev `/` = 904-byte unstyled skeleton at e15d7ca2; `/roadmap` fine; dev-holding fine.

- Public roadmap first: #425, #426, #457, #759, #1068 are P0; #1068 blocks #759; #1149 blocks #1068.
- #425: **"Link + plain frame"**; link words "Follow the progress" (he picked "Follow our progress", reworded as the option said), id "Ikuti perkembangannya" (Google both ways).
- #457: **"Smallest useful check"**: once a day, the production roadmap's board read only; ~2 requests a day; Estimate 2. Recorded on #457 and #759.
- Board guard: **"Add it for every project"**: `~/.claude/hooks/in-progress-needs-a-branch.py` (+ `.test.py`, 10 cases, red on a stub, mutation-checked, live-checked), registered in `~/.claude/settings.json`; global CLAUDE.md names it.
- Via peers: git hooks queue on the lock (#1169); move to playwright-devices 0.3.1 now (#1168).

## In flight

- **#1168**: PR #1170 squash-merged as 3cec8c09 (green on head 9260b35c); lockfile on 0.3.1 read from develop; playwright-devices-25 told. Worktree and local branch removed (remote was already gone). Next: read dev deploy run 46262461240 (was in progress at 19:39), then shut #1168 with evidence (AC1 lockfile 0.3.1 / `>=0.3.1`, AC2 CI green on 9260b35c + local gates, AC3 message sent).
- **#425 / draft PR #1172**: head f3a3db63 (`../yawelo-idle-425`), develop 3cec8c09 merged in (008211c9). AC8 green on run 46261159854 (prod-site step 18 s; limit now 1 min). AC9 done in code: `scripts/prod-bundle-check.ts` + `npm run check:prod-bundle` step in the browsers job; first real run caught the dev door table in the prod bundle, so `SITE_DOOR`/`doorTo` moved to `apps/site/worker/site-door.ts`; check then passed in 1.2 s; 20 unit tests red on a stub first; 5 mutations caught. Local gates: format, lint, typecheck pass; unit 15,278/15,279 (the one failure is #971's rate-memo 1 s timeout, 43 ms alone, logged on #971). Next: `~/.claude/scripts/pr-verdict.sh 1172`; set the bundle step's limit from its CI time (3x, #476); mark ready; merge when green; then #1173.
- **#1175** (new, P2, 3 pts, Todo): wrangler 4.169.1 without the `node-domexception` install warning that holds Dependabot #1131 red since 11-26. Research comment on the ticket (candidate: `overrides` formdata-node 6, unmeasured).
- **New release process (Shyden via repo-template-71, 2026-11-29)**: tag-driven releases replace release PRs/cuts. Until the template lands (repo-template#231-#237): no new release, default branch unchanged. Clashes sent to repo-template-71 (default branch already develop, PR-to-main deploy-prod + rollback-prod and their pin tests, no TEST deploy workflow, no cron). File the adoption ticket when the pattern arrives.
- **#1176** (new, P2, 1 pt, Todo): workflow environment `url:`s still name the old shyden.co.uk hosts.
- **#1166** (Todo): shut after reading the next production release's verify.
- **#426**: Cloudflare refuses a rollback across the Roadmap class's creation; AC2 takes the refusal branch.
- **#343**: open for AC3, Shyden's Buttondown steps.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. Dev deploy 46262461240 → shut #1168.
3. `~/.claude/scripts/pr-verdict.sh 1172` → AC9 step limit, ready, merge; then #1173 (red test first: dev's pages vs prod's).
4. #1175 when its priority comes up.
5. Progress page: copy `.superpowers/road-to-launch.v75.html` to v76, re-read `board-progress.ts`, publish to the URL in `~/.claude/progress-pages.json`.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
