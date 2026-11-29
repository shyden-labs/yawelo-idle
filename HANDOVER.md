# Handover: Yawelo Idle

**Written:** 2026-11-29 13:06 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 1ac28f1a (#1164). main at e9345241. No Colima, simulator or USB claim held.

## In flight

- **#343** (P0, In Progress), branch `compliance/343-launch-list-law`, worktree `../yawelo-idle-343`, head 2c378804, one docs commit, pushed; **PR #1165** into develop, CI running (read 13:03 WIB: in progress, nothing failed). It adds `docs/compliance/launch-list.md` (AC2): Buttondown's DPA and API checked against UU PDP. Two gaps: the 72-hour processor breach notice can use up the whole UU PDP window, and click tracking goes beyond the list's purpose (recommendation: turn it off). It also recommends an Art. 56(4) consent line on the #344 form (commented on #344).
- Three unit runs, all on #971: 2, 8 and 7 failures, all 1 s timeouts or knock-ons from them. The third run (12:46 WIB) started at load 2 but with only 461 MB swap free, so memory is the common factor. VoyageMap passes 35/35 alone; its length failure is a timed-out test's body spilling into the next test. The diff is one docs file, so CI is its measurement.
- Progress page v68 published 13:04 WIB (live had a 09:07 version; v68 built from it).

## Done this session

- PR #1164 merged (1ac28f1a); #635 closed by hand with each AC cited; its worktree and branches removed.

## Resume steps

1. `ListAgents`. `~/.claude/scripts/pr-verdict.sh 1165` in the background (it can return while runs are in progress: re-read).
2. Merge #1165 when every required step is green on head 2c378804 (`--match-head-commit` from a file). #343 stays open for AC3 (below). Then remove `../yawelo-idle-343` and its branches.
3. Run board-next from `../yawelo-idle-dev-scripts` (detach to origin/develop first). #423 waits on #343; #425/#426 wait on #784 (DEV key swap by Shyden, 2026-11-22, proven by green dev deploys; check what else is left on #784).

## Parked for Shyden

- #343 AC3: sign up the second free Buttondown account (dev list) on another address; then turn click tracking off on both accounts (open tracking is off unless turned on), read back from settings; then a test unsubscribe on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then close.
- #344: approve the "I am 18 or older" line and the "held by Buttondown in the United States" line (en + id) when that story is worked.

## Devices

#1149 (P0) blocks #992 and #993. Yawelo has no device code yet.
