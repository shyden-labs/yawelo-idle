# Handover: Yawelo Idle

**Written:** 2026-11-30 01:40 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 1b42257c (dev deploy run 46294174050: deployed and verified, **site-smoke red**, below). No Colima, simulator or USB claim held; no local server running.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (global rule): #1173 in flight, below.
- **dev-holding.yaweloidle.com: "Remove it now"** (23:30 WIB, #1173 AC5): filed as **#1178** (P2, 3 pts, Todo, blocked by #1173).
- Earlier today: public roadmap tickets #425, #426, #457, #759, #1068 are P0; #425 "Link + plain frame", words "Follow the progress" / "Ikuti perkembangannya"; #457 "Smallest useful check"; in-progress-needs-a-branch hook for every project.

## In flight

- **#1173** (In Progress): PR #1179 merged (1b42257c). Dev's `site-smoke` then failed in all 4 browsers (`tests/site/roadmap.spec.ts:95`: page scrolls 160 px sideways at 320 px, map box 0). Fix: draft **PR #1184** (`../yawelo-idle-1173c`, branch `site/1173-roadmap-frame-width`, head dc411d41): `holding.css` `.stage > [data-voyage-map] { align-self: stretch; min-width: 0 }`. Measured on dev in Chrome with the rule injected: overflow 160 → 0, map box scrolls 352 px (both languages). Unit 15293 passed. Next: CI green + Sonar → ready, merge (SHA file + `test -s` in the same command; #1173 to Todo in the same call), read dev's `site-smoke` by name, then shut #1173 (evidence comment), unblock #1178.
- **#1181** (P0, In Progress, new): dev door's embed swap answered Access's login page as a JSON 200 (measured in Chrome). Draft **PR #1183** (`../yawelo-idle-1181`, head 51c3a63e): `redirect: 'manual'`, 3xx → 502, 200 that isn't JSON with a string `pass` → 502; 4 tests red first. Unit 15298 passed. The template sign-in answers `{"pass":"…"}` (repo-template `scripts/dev-pass/signin.ts:72`, read); the template took the same fix (repo-template#238) and will add the pass check (#241). Other half: shyden.co.uk#1263 AC5 (Access Bypass app on `dev-signin.shyden.co.uk/embed`), waiting on Shyden; shyden-co-uk-ff messages when live. Then AC2: re-measure in Chrome (`fetch('/__devpass/embed?for=shydesk.shydesk-non-prod.workers.dev',{method:'POST'})` from a dev.yaweloidle.com page; report status, aud, kind, never the token) and tell shydesk-01 (it holds shydesk#302 until then).
- **#1182** (P0, 3 pts, Todo, new; blocks #1175): CI "Integration tests" runs 178–296 s against its 5-min limit (17 runs measured); PR #1180 timed out. **Shyden: "Make the test faster"** (keep 5 min). Long pole `tests/integration/pre-push.test.ts` (4 concurrent whole-repo copies; per-case times and three candidate routes on #1182). Next ticket by priority after the PRs above.
- **#1175** (In Progress): draft **PR #1180** (head 0e522675), everything green except build-and-test (Integration timeout, #1182). Waits on #1182; then re-push nothing, just let CI run on #1182's merge via update-branch.
- **New release process** (repo-template-71): wait for repo-template#231-#237; no new release until then.
- **#1166**, **#426**, **#343**: as before.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`; read peer messages (shyden-co-uk-ff on /embed shape and the Bypass).
2. PR #1184 (#1173 fix) and PR #1183 (#1181): all 7 checks passed at 05:19 WIB; re-read the head SHA, mark ready, merge.
3. #1182 (make pre-push.test faster), then #1175's PR #1180, then #1178.
4. Progress page: v83 published 05:19 WIB (version 211); next copy v83 to v84.

## Parked for Shyden

- shyden.co.uk#1263 AC5: approve the Access Bypass app on dev-signin's /embed (asked by shyden-co-uk-ff).

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
