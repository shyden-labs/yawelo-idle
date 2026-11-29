# Handover: Yawelo Idle

**Written:** 2026-11-30 01:17 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 1b42257c. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (global rule): #1173 in flight, below.
- **dev-holding.yaweloidle.com: "Remove it now"** (23:30 WIB, #1173 AC5): filed as **#1178** (P2, 3 pts, Todo, blocked by #1173).
- Earlier today: public roadmap tickets #425, #426, #457, #759, #1068 are P0; #425 "Link + plain frame", words "Follow the progress" / "Ikuti perkembangannya"; #457 "Smallest useful check"; in-progress-needs-a-branch hook for every project.

## In flight

- **#425**: PR #1172 squash-merged into develop (53d67f26), branch and worktree removed. Ticket open (Todo) for **AC4 only**: Shyden reads the production account's Workers plan (billing page).
- **#1173** (Todo): PR #1179 squash-merged (1b42257c; head e39da97d, every check green, Sonar 0 new issues), worktree and branch gone. Dev deploy run 46294174050 was running at 01:17. Next: read it by job name, re-measure dev `/roadmap` and `/id/roadmap` in Chrome (Holding frame + voyage map styled, like production), evidence on #1173, shut it, unblock #1178.
- **#1175** (In Progress): draft **PR #1180** (`../yawelo-idle-1175`, head 0e522675): wrangler ^4.169.1 + `overrides.cloudflare.formdata-node: 6.0.3`; door harness copies ordinary answers into Node's Response, 101 stays miniflare's (Node refuses 101, measured); a now-unneeded `as Input` dropped. Local: typecheck 0, lint clean, unit 15290 passed, `npm ls node-domexception` empty. CI was running at 01:17. Next: green → ready, merge (SHA file written in the same command, `test -s`), dev deploy read, close Dependabot #1131 as superseded, shut #1175.
- **shydesk-01** asked (shydesk#302) when #1078's embed pass is on DEV: told it is live since #1142 (00:34 WIB; `/support/` 401 without a pass, measured), `/__devpass/embed?for=`; end-to-end swap not measured; asked it for the `for=` host to check.
- **New release process** (repo-template-71): wait for repo-template#231-#237; no new release until then.
- **#1166**, **#426**, **#343**: as before (next prod release's verify; rollback refusal branch; Shyden's Buttondown steps).

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. #1173 deploy + Chrome measurement (above).
3. PR #1180 (#1175), then #1178.
4. Progress page: v81 published 01:25 WIB (version 209); next copy v81 to v82.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
