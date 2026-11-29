# Handover: Yawelo Idle

**Written:** 2026-11-29 19:15 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at e15d7ca2. No Colima, simulator or USB claim held. Chrome tab 783755 left on dev.yaweloidle.com/roadmap for Shyden.

## Shyden's rulings today (all by AskUserQuestion)

- **Dev is never behind live** (19:10 WIB, after seeing dev.yaweloidle.com as a white page): dev = what is live plus what is about to ship. Global CLAUDE.md rule added; ticket **#1173** (P0, 3 pts, Todo, blocked by #425): dev home serves production's build (#425's coming-soon + roadmap link) + dev strip; unfinished pages only as extras; a test compares dev's pages with prod's. Measured: dev `/` = 904-byte unstyled skeleton at e15d7ca2; `/roadmap` fine; dev-holding fine.

- Public roadmap first: #425, #426, #457, #759, #1068 are P0; #1068 blocks #759; #1149 blocks #1068.
- #425: **"Link + plain frame"**; link words "Follow the progress" (he picked "Follow our progress", reworded as the option said), id "Ikuti perkembangannya" (Google both ways).
- #457: **"Smallest useful check"**: once a day, the production roadmap's board read only; ~2 requests a day; Estimate 2. Recorded on #457 and #759.
- Board guard: **"Add it for every project"**: `~/.claude/hooks/in-progress-needs-a-branch.py` (+ `.test.py`, 10 cases, red on a stub, mutation-checked, live-checked), registered in `~/.claude/settings.json`; global CLAUDE.md names it.
- Via peers: git hooks queue on the lock (#1169); move to playwright-devices 0.3.1 now (#1168).

## In flight

- **#1166** (Todo): PR #1167 merged as 1a45e717; dev deploy 46252789802 green in every job. AC1, AC2 met; AC3's dev half assumed a byte check that deploy-dev does not have (only `scripts/verify-prod.ts` compares media), recorded on #1166. **Shut it after reading the next production release's verify** (Shyden approves the release).
- **#1168 / PR #1170** (P2): green on c7a1ea51 but 2 behind develop (merge hook refused); develop merged in and pushed as 9260b35c (`../yawelo-idle-1168`). Next: `~/.claude/scripts/pr-verdict.sh 1170`; if green on 9260b35c, squash-merge (`--match-head-commit` from a file), read the dev deploy, shut #1168 with evidence, clean worktree + branches.
- **#425 / draft PR #1172**: CI red by name as intended (run 46258224099: 11 prod.test.ts + 4 prod-site tests × 4 browsers, link not found; red step took 110 s of its 3 min). Code now pushed as b88d2f57: 78105d24 (Holding `kind: 'roadmap'` frame + `roadmapLink` prop, prod roadmap pages, shared `src/views/RoadmapContent.astro`, `src/roadmap/VoyageMount.astro` + `mount.ts` since an Astro island's 2 inline scripts break `script-src 'self'`; mount.test.ts red then green, 3 mutations caught; unit 15,258 passed) and b88d2f57 (tsconfig excludes dist-prod). 0c8dc095/74669b54 are a WIP commit + revert (a Roadmap.astro refactor written before its test; the checkout hook said commit then revert). Drafts in `.superpowers/sdd/425/` were NOT used (written before red). Next: `pr-verdict.sh 1172`; expect every test green; set the prod-site step's limit from the green run; then AC9 (`wrangler deploy --dry-run` of `apps/site/prod/wrangler.jsonc` in CI). Then #1173.
- **#426**: Cloudflare refuses a rollback across the Roadmap class's creation (quotes on #426); AC2 takes the refusal branch.
- **#1169**: **done**: PR #1171 merged as e15d7ca2, ticket shut with the evidence, worktree and branches removed.
- **Board guard**: `$VAR` ids now refused with a message asking for literal ids (case red on the old hook, 11 of 11 green; backup `~/.claude/hooks/in-progress-needs-a-branch.py.bak-2026-11-29`). Live: allowed #1169's move once PR #1171 named it.
- **#343**: open for AC3, Shyden's Buttondown steps.

## Resume steps

1. `ListAgents`; `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"`.
2. `~/.claude/scripts/pr-verdict.sh 1170` (merge if green on 9260b35c) and `~/.claude/scripts/pr-verdict.sh 1172` (green expected on b88d2f57).
3. #425: step limit, AC9; then #1173 (red test first: dev's pages vs prod's).
4. #1166 as above.
5. Progress page: copy `.superpowers/road-to-launch.v73.html` to v74, re-read `board-progress.ts`, publish to the URL in `~/.claude/progress-pages.json`.

## Parked for Shyden

- #425 AC4: the production account's Workers plan (billing page).
- #343 AC3: second Buttondown account, click tracking off, a test unsubscribe.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.
