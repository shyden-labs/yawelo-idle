# Handover: Yawelo Idle

**Written:** 2026-11-29 07:46 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 35365624 (#986). main at e9345241. No Colima, simulator or USB claim held.

## In flight

- **PR #1164** (`compliance/635-data-protection-law`, worktree `../yawelo-idle-635`, head ea249e31, one docs commit, pushed): the #635 research note `docs/compliance/data-protection-law.md`, plus spec §14.1/D11/§10.1 and website spec §6.1 updates. The unit suite passed on the laptop (15,215 of 15,215). CI was running at hand-off: board-orphans passed; build-and-test and sonarcloud were in progress.
- #635 is In Progress. It closes by hand after the merge, with each AC cited: AC1 is the note, AC2 Shyden's answers (recorded in the note), AC3 the counted search table, AC4 the re-rank section.

## Done this session

- #635 research: Indonesia's UU 27/2022 governs. Shyden's answers (2026-11-29): under-18s play on the device until a parent consents; free-text names stay; the game is not aimed at the EU or UK, with no representatives; no paid review; the log store is chosen when logging ships.
- Filed #1162 (under-18 on-device mode plus parent consent, P3, 8 points) and #1163 (OCR and read PP 33/2026, PP 71/2019 and PP 17/2025, P3, 3 points). #246 is now blocked by #1163. Comments on #344 (age box to 18+), #246 and #929.
- Progress page republished (v66, 07:45 WIB).

## Resume steps

1. `ListAgents`; read PR #1164's CI (`~/.claude/scripts/pr-verdict.sh 1164`, in the background). Merge into develop if every step is green on the head SHA.
2. After the merge: close #635 by hand with the AC citations, then remove the worktree `../yawelo-idle-635` and the local and remote branch.
3. Run board-next from `../yawelo-idle-dev-scripts` (detach to origin/develop first).

## Parked for Shyden

- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- Buttondown (#343): the second free account's API key goes in as a dev secret.
- #1152 AC4: read the next release's deploy-prod run, then close.
- #344: approve the new launch-list line "I am 18 or older" (en + id) when that story is worked.

## Devices

#1149 (P0) blocks #992 and #993. Yawelo has no device code yet.
