# Handover: Yawelo Idle

**Written:** 2026-11-29 22:05 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 3cec8c09. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (19:10 WIB, after seeing dev.yaweloidle.com as a white page): dev = what is live plus what is about to ship. Global CLAUDE.md rule added; ticket **#1173** (P0, 3 pts, Todo, blocked by #425): dev home serves production's build (#425's coming-soon + roadmap link) + dev strip; unfinished pages only as extras; a test compares dev's pages with prod's. Measured: dev `/` = 904-byte unstyled skeleton at e15d7ca2; `/roadmap` fine; dev-holding fine.

- Public roadmap first: #425, #426, #457, #759, #1068 are P0; #1068 blocks #759; #1149 blocks #1068.
- #425: **"Link + plain frame"**; link words "Follow the progress" (he picked "Follow our progress", reworded as the option said), id "Ikuti perkembangannya" (Google both ways).
- #457: **"Smallest useful check"**: once a day, the production roadmap's board read only; ~2 requests a day; Estimate 2. Recorded on #457 and #759.
- Board guard: **"Add it for every project"**: `~/.claude/hooks/in-progress-needs-a-branch.py` (+ `.test.py`, 10 cases, red on a stub, mutation-checked, live-checked), registered in `~/.claude/settings.json`; global CLAUDE.md names it.
- Via peers: git hooks queue on the lock (#1169); move to playwright-devices 0.3.1 now (#1168).

## In flight

- **#1168**: shut 2026-11-29 with evidence (lockfile 0.3.1, CI green on 9260b35c, dev deploy 46262461240 success on 3cec8c09).
- **#1176**: closed not planned: filed from this stale handover checkout (lacks ad8d9332/#1043); develop and main already name yaweloidle.com. Memory saved: measure from origin/develop.
- **#425 / draft PR #1172**: head 727931a7 (`../yawelo-idle-425`). Run 46263356570 went red on one real failure (script-loads' SCRIPTS list lacked `scripts/prod-bundle-check.ts`, now added) and board-orphans on a GitHub HTTP 504 (re-runs on the push). AC9 bundle step: 2 s on CI, limit stays 1 min (Actions' minimum), comment updated. CI on 727931a7 was in progress at 22:05. Next: `~/.claude/scripts/pr-verdict.sh 1172`; if green, mark ready and squash-merge; then #1173 (red test first: dev's pages vs prod's).
- **#1175** (new, P2, 3 pts, Todo): wrangler 4.169.1 without the `node-domexception` install warning that holds Dependabot #1131 red since 11-26. Research comment on the ticket (candidate: `overrides` formdata-node 6, unmeasured).
- **New release process (Shyden via repo-template-71, 2026-11-29)**: tag-driven releases replace release PRs/cuts. Until the template lands (repo-template#231-#237): no new release, default branch unchanged. Clashes sent to repo-template-71 (default branch already develop, PR-to-main deploy-prod + rollback-prod and their pin tests, no TEST deploy workflow, no cron). File the adoption ticket when the pattern arrives.
- **#1166** (Todo): shut after reading the next production release's verify.
- **#426**: Cloudflare refuses a rollback across the Roadmap class's creation; AC2 takes the refusal branch.
- **#343**: open for AC3, Shyden's Buttondown steps.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. `~/.claude/scripts/pr-verdict.sh 1172` → ready, merge; then #1173.
3. #1175 when its priority comes up.
4. Progress page: v77 published 22:04 WIB (version 205); next copy v77 to v78.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
