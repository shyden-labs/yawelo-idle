# Handover: Yawelo Idle

**Written:** 2026-11-29 18:50 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at e15d7ca2. No Colima, simulator or USB claim held.

## Shyden's rulings today (all by AskUserQuestion)

- Public roadmap first: #425, #426, #457, #759, #1068 are P0; #1068 blocks #759; #1149 blocks #1068.
- #425: **"Link + plain frame"**; link words "Follow the progress" (he picked "Follow our progress", reworded as the option said), id "Ikuti perkembangannya" (Google both ways).
- #457: **"Smallest useful check"**: once a day, the production roadmap's board read only; ~2 requests a day; Estimate 2. Recorded on #457 and #759.
- Board guard: **"Add it for every project"**: `~/.claude/hooks/in-progress-needs-a-branch.py` (+ `.test.py`, 10 cases, red on a stub, mutation-checked, live-checked), registered in `~/.claude/settings.json`; global CLAUDE.md names it.
- Via peers: git hooks queue on the lock (#1169); move to playwright-devices 0.3.1 now (#1168).

## In flight

- **#1166** (Todo): PR #1167 merged as 1a45e717; dev deploy 46252789802 green in every job. AC1, AC2 met; AC3's dev half assumed a byte check that deploy-dev does not have (only `scripts/verify-prod.ts` compares media), recorded on #1166. **Shut it after reading the next production release's verify** (Shyden approves the release).
- **#1168 / PR #1170** (P2): cause found and fixed on Yawelo's side (not a playwright-devices change; correction on #1168, playwright-devices-25 told): `scripts/one-suite-check.ts` now passes `repoFolder(cwd, report.config.rootDir)` to `testsByTarget`, matching the 0.3 assertion counter's ids. Unit test red with the CI message, then green; unit suite 15,216 passed. Pushed as c7a1ea51 (`../yawelo-idle-1168`); CI running. Next: `~/.claude/scripts/pr-verdict.sh 1170`; if green on that head, squash-merge, read the dev deploy, shut #1168 with evidence, clean the worktree and branches.
- **#425 / draft PR #1172**: CI **red by name as intended** (run 46252570589: the 11 `apps/site/test/prod.test.ts` tests, nothing else; list in `../yawelo-idle-425/.superpowers/sdd/425/ci-red-46252570589.txt`). AC8: new `prod-site` browser suite committed and pushed as 4b39076e (at 18:49 WIB sonar-coverage was red with exactly the 11 expected `prod.test.ts` tests; build-and-test still running) (`playwright.prod-site.config.ts`, `tests/prod-site/`, `npm run test:prod-site`, CI step after the web smoke, suite registered in one-suite-check, desktop-targets, tsconfig, guards). Its two unit rows ran red then green; unit suite 15,252 passed (log `.superpowers/sdd/425/unit-ac8.log`). Next: read the 4 new tests red by name on CI (expected: link not found on the stub pages), set the step's limit from the run. Then copy the drafts in `.superpowers/sdd/425/pages/` (→ `apps/site/prod/pages/`) and `Holding.astro.draft` (→ `apps/site/src/layouts/Holding.astro`), add svelte() to `astro.prod.config.ts`. The page is dark-only (`color-scheme: dark`); `tests/unit/holding-contrast.test.ts` already pins `--mint` on both backgrounds.
- **#425** (P0, 5 pts), `../yawelo-idle-425`, branch `site/425-prod-site-worker`, 4 commits to 4b39076e (config + entry; headers + link copy; CI-only build tests + stub pages; AC8 suite). Unit suite passed (15,250); pushed; draft PR #1172 (see above). Then AC9 (CI `wrangler deploy --dry-run` of `apps/site/prod/wrangler.jsonc`). AC4 waits on Shyden.
- **#426**: Cloudflare refuses a rollback across the Roadmap class's creation (quotes on #426); AC2 takes the refusal branch.
- **#1169**: **done**: PR #1171 merged as e15d7ca2, ticket shut with the evidence, worktree and branches removed.
- **Board guard**: `$VAR` ids now refused with a message asking for literal ids (case red on the old hook, 11 of 11 green; backup `~/.claude/hooks/in-progress-needs-a-branch.py.bak-2026-11-29`). Live: allowed #1169's move once PR #1171 named it.
- **#343**: open for AC3, Shyden's Buttondown steps.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. `~/.claude/scripts/pr-verdict.sh 1170` (merge if green) and `~/.claude/scripts/pr-verdict.sh 1172`; read the 4 new `tests/prod-site` tests red by name (plus the 11 prod.test.ts ones), then the pages.
3. #1166 as above.
4. #425 pages after CI red; #1169.
5. Progress page: `copy `.superpowers/road-to-launch.v72.html` to v73 and edit (re-read `board-progress.ts` first), publish to the URL in `~/.claude/progress-pages.json`.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
