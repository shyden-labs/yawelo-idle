# Handover: Yawelo Idle

**Written:** 2026-11-29 23:59 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 53d67f26. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (global rule): #1173 in flight, below.
- **dev-holding.yaweloidle.com: "Remove it now"** (23:30 WIB, #1173 AC5): filed as **#1178** (P2, 3 pts, Todo, blocked by #1173).
- Earlier today: public roadmap tickets #425, #426, #457, #759, #1068 are P0; #425 "Link + plain frame", words "Follow the progress" / "Ikuti perkembangannya"; #457 "Smallest useful check"; in-progress-needs-a-branch hook for every project.

## In flight

- **#425**: PR #1172 squash-merged into develop (53d67f26), branch and worktree removed. Ticket open (Todo) for **AC4 only**: Shyden reads the production account's Workers plan (billing page).
- **#1173 / draft PR #1177** (`../yawelo-idle-1173`, branch `site/1173-dev-never-behind-live`, head ab8f3881): tests red first on CI (run 46281702170, 8 new tests failing by name), then code: dev's `/`, `/id/` and 404s render `Holding` with `devStrip` (+ roadmap link on home); `holding-video.ts` integration copies the play rule into dev's dist; `views/Home.astro`, `views/NotFound.astro`, `launchListSoon` removed; `tests/live-pages.ts` comparison (unit-tested, mutation-checked). Unit suite 15289 passed locally. CI on 4b17c08f failed on one old test alone (apps/door door-in-front, the superseded #1078 expectation); bfb097ee updated it (all tests green); SonarCloud then failed on new-code coverage 75% < 80% (the holdingVideo hook line), so ab8f3881 adds a mutation-checked hook test; under CI at 00:20 WIB. Next: if green, mark ready, squash-merge; then AC4 (real browser on dev after deploy, light and dark; the coming-soon page is dark-only, so both schemes show the dark page: record that) and close.
- **#1175** (P2): ShyTalk (#575, PR #578) and shyden.co.uk PROVED the override `"overrides": { "cloudflare": { "formdata-node": "6.0.3" } }` with wrangler 4.169.1 by real dev deploys (ShyTalk run 46284246810). shyden.co.uk also had to move workerd 1.20261127.1's allowScripts entry. Recorded on #1175. Do it next: own branch, red first (npm ci warning), measure our dev deploy.
- **New release process** (repo-template-71): wait for repo-template#231-#237; no new release until then.
- **#1166**, **#426**, **#343**: as before (next prod release's verify; rollback refusal branch; Shyden's Buttondown steps).

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. `~/.claude/scripts/pr-verdict.sh 1177` (it can return while queued: re-run once the run finishes). Green → `gh pr ready 1177`, merge with `--match-head-commit` from a file; clean branch and worktree; #1173 AC4 after the dev deploy.
3. #1175, then #1178.
4. Progress page: v78 published 23:58 WIB (version 206); next copy v78 to v79.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
