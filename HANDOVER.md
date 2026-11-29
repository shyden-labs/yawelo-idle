# Handover: Yawelo Idle

**Written:** 2026-11-29 08:21 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 1ac28f1a (#1164). main at e9345241. No Colima, simulator or USB claim held.

## In flight

- **#343** (P0, In Progress), branch `compliance/343-launch-list-law`, worktree `../yawelo-idle-343`, head 2c378804, one docs commit, **not pushed**. It adds `docs/compliance/launch-list.md` (AC2): Buttondown's DPA and API checked against UU PDP. Two gaps: the 72-hour processor breach notice can use up the whole UU PDP window, and click tracking goes beyond the list's purpose (recommendation: turn it off). It also recommends an Art. 56(4) consent line on the #344 form (commented on #344).
- Unit runs, both recorded on #971: the first commit had 2 timeouts (load 19, swap 6.5 GB); 2c378804 had 8 failures, 6 of them 1 s timeouts (load 105, swap 8.1 GB, a peer's Java at 111 % CPU). No clean run yet, so no push. Re-run when the laptop is quiet: `cd ../yawelo-idle-343 && source ~/.claude/scripts/test-lock.zsh heavy unit-343 && npm run test:unit`.
- Progress page v67 published 08:30 WIB.

## Done this session

- PR #1164 merged (1ac28f1a); #635 closed by hand with each AC cited; its worktree and branches removed.

## Resume steps

1. `ListAgents`. Re-run the unit suite in `../yawelo-idle-343`; push only on 15,215 of 15,215, then open the PR into develop (`Refs #343`) and read CI with `~/.claude/scripts/pr-verdict.sh <pr>` in the background.
2. Merge when every step is green on the head SHA. #343 stays open for AC3 (below).
3. Run board-next from `../yawelo-idle-dev-scripts` (detach to origin/develop first).

## Parked for Shyden

- #343 AC3: sign up the second free Buttondown account (dev list) on another address; then turn click tracking off on both accounts (open tracking is off unless turned on), read back from settings; then a test unsubscribe on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then close.
- #344: approve the "I am 18 or older" line and the "held by Buttondown in the United States" line (en + id) when that story is worked.

## Devices

#1149 (P0) blocks #992 and #993. Yawelo has no device code yet.
