# Handover: Yawelo Idle

**Written:** 2026-11-30 06:45 WIB, session `yawelo-idle-79`. Branch `handover/2026-10-17-d`. develop at 1f0744b4 (#1183). No Colima, simulator or USB claim held; no local server running.

## Shyden's rulings (all by AskUserQuestion)

- **dev-holding.yaweloidle.com: "Remove it now"** (2026-11-29, #1173 AC5): #1178, in flight below.
- **#1182: "Make the test faster"**, keeping the 5-minute limit.
- New global rule 2026-11-30: a smoke test runs only after a deploy: filed #1186.

## Done this session

- **#1173 closed**: PR #1184 merged (903657f3); deploy-dev 46321832017 green in every job incl. site-smoke; Chrome at 320 px: 0 px sideways, map 288 px, en + id (comment 7264462239).
- **#1181 closed**: PR #1183 merged (1f0744b4); deploy-dev 46323008877 green; Chrome on the new code: 200 JSON `{pass}`, aud shydesk, kind embed, 300 s (comment 7264606788). shydesk-b3 unblocked shydesk#302.
- Filed **#1186** (P2, 5, Todo, blocked by repo-template#243). repo-template-62 messages when #243 merges.
- Progress page v84 published (version 212). v85 followed at 06:39 WIB with the right time.

## In flight

- **#1182** (P0, In Progress): draft **PR #1185** (head 6b141092, `../yawelo-idle-1182`). Measured (comment 7264623755): step 203 s (was 208); type-stop 206 → 154 s; clean 203 → 200.6 s, so `--incremental` did not help on CI. Next: (1) find out whether the copies read `*.tsbuildinfo`; if `--incremental` adds nothing, take it out again (value test); (2) lint is now the long pole: route (a) `scripts/lint.ts` stops at its first failing group and the lint break goes in the first group. That changes what a developer sees locally, so ask Shyden first (AskUserQuestion, plain words); (3) AC2 = slowest of the next 10 runs < 210 s.
- **#1178** (In Progress): draft **PR #1187** (head 5a023748, `../yawelo-idle-1178`). 13 unit tests red first by name. One slip to tell Shyden: `web-smoke-harness`'s dev-verified pin was changed after the code, not red first (dev-config's red test covers the same change). verify-prod's end-to-end case is kept without the door. Next: draft PR, CI, merge. Then AC4: delete the Worker `yawelo-idle-holding-dev` in the non-prod account and read it back. The `dev-holding.yaweloidle.com` custom domain was removed from the live door at 06:50 WIB, at Shyden's request; it's read back and no longer resolves (comment 7264772300). **#1187 must merge before the next release**, or the release's door deploy adds the domain back.
- **#1175**: PR #1180 waits on #1182; update-branch after #1185 merges.
- **New release process** (repo-template-71): wait for repo-template#231-#237.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`; read peer messages.
2. #1178: PR #1187 CI, then merge and AC4/AC5. #1182: steps above.
3. Progress page: v86 published 06:51 WIB (version 214); next copy v86 to v87.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
