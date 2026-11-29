# Handover: Yawelo Idle

**Written:** 2026-11-30 00:45 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 75c11f2b. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (global rule): #1173 in flight, below.
- **dev-holding.yaweloidle.com: "Remove it now"** (23:30 WIB, #1173 AC5): filed as **#1178** (P2, 3 pts, Todo, blocked by #1173).
- Earlier today: public roadmap tickets #425, #426, #457, #759, #1068 are P0; #425 "Link + plain frame", words "Follow the progress" / "Ikuti perkembangannya"; #457 "Smallest useful check"; in-progress-needs-a-branch hook for every project.

## In flight

- **#425**: PR #1172 squash-merged into develop (53d67f26), branch and worktree removed. Ticket open (Todo) for **AC4 only**: Shyden reads the production account's Workers plan (billing page).
- **#1173**: PR #1177 squash-merged (75c11f2b) after every check green on ab8f3881 (door test updated to the new ruling; a hook test lifted Sonar new-code coverage over 80%). Branch and worktree removed. Ticket open for **AC4**: dev deploy run 46290364795 (75c11f2b) was in progress at 00:45; when it succeeds, open dev.yaweloidle.com `/` and `/id/` in the Yawelo Chrome profile, light and dark (the page is dark-only, so both show the dark page: record that), check stylesheet, video and roadmap link; evidence on #1173; then shut it and unblock #1178.
- **#1175** (In Progress, local branch `deps/1175-wrangler-4-169` in `../yawelo-idle-1175`, uncommitted, unpushed): wrangler ^4.169.1 + `overrides.cloudflare.formdata-node: 6.0.3` passes the warning gate and the unit suite (measured; comment on #1175). Blocked locally by typecheck TS2322 at `apps/door/test/door-in-front.test.ts:189` (`outboundService` now wants Node's global Response). Next: red-first fix at that boundary, no cast; then PR, CI, dev deploy, and shut Dependabot PR 1131 as superseded.
- **New release process** (repo-template-71): wait for repo-template#231-#237; no new release until then.
- **#1166**, **#426**, **#343**: as before (next prod release's verify; rollback refusal branch; Shyden's Buttondown steps).

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. `gh run view 46290364795 --json conclusion`; on success #1173 AC4 (above), then shut it.
3. #1175 (typecheck fix above), then #1178.
4. Progress page: v79 published 00:40 WIB (version 207); next copy v79 to v80.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
