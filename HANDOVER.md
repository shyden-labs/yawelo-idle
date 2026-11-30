# Handover: Yawelo Idle

**Written:** 2026-11-30 07:28 WIB, session `yawelo-idle-79`. Branch `handover/2026-10-17-d`. develop at c31a29d1 (#1185). No Colima, simulator or USB claim held; no local server running.

## Shyden's rulings (all by AskUserQuestion)

- **#1182: lint keeps checking every group** (2026-11-30); no stop at first failure.
- Yawelo Chrome profile connected; Worker delete approved ("Connected, go ahead").

## Done this session

- **#1178 closed**: PR #1187 merged (0d75f932); deploy-dev 46325745046 green in every job. Worker `yawelo-idle-holding-dev` deleted in Non-Prod and read back (4 Workers left); dev-holding doesn't resolve (comment 7265016915).
- **#1182**: PR #1185 merged (c31a29d1): type break moved to scripts/, `--incremental` tried and dropped (normalised by format time it saved nothing; table in comment 7265108830). **AC2 not met**: the clean case runs at about 6x format, ~255 s on a slow runner. Ticket is Todo; the next idea must cut the clean case.
- Filed **#1188** (P0, 3, In Progress): dev site Worker, 142 uncaught exceptions a day, observability off. Hypothesis to test, not proven: the board re-read every 10 min (errors ~6/h).
- **#1186 unblocked** (repo-template#243 closed, 21e374a); copy list on the ticket (comment 7265142439). ETA given to repo-template-62: start 2026-12-01, land by 2026-12-02, low confidence. Message it when #1186 lands.
- PR #1180 (#1175) branch updated after #1185.
- Progress page v87 published 07:27 WIB (version 215).

## In flight

- **#1188**: **PR #1189** (`../yawelo-idle-1188`, branch `fix/1188-site-dev-exceptions`) turns on site-dev logs. CI running. Next: merge (update-branch first if behind), wait for the dev deploy, then read the exceptions in Non-Prod → `yawelo-idle-site-dev` → Observability (Yawelo Chrome profile), and record them on #1188 (AC1). Then a red test reproducing the throw, the fix, 24 h of 0 errors (AC3), and a check of the live Worker (AC4).
- **#1180** (#1175): CI on the updated branch; merge when green.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`; read peer messages.
2. `~/.claude/scripts/pr-verdict.sh 1189` and `1180`; merge each when every check is green on its head.
3. #1188 AC1 as above. Then #1182 (clean case), then #1186.
4. Progress page: copy v87 to v88.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
