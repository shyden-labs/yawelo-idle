# Handover: Yawelo Idle

**Written:** 2026-12-09 05:07 WIB, before Shyden shut the laptop down (this session only answered repo-template#328; the rest is unchanged from 2026-12-08 15:39 WIB). One checkout only (Shyden's 2026-12-08 rule: branches by `git switch -c` here, no worktrees; after a switch whose lockfile differs, `npm ci` and remove stale build folders by name). Main checkout on `handover/2026-10-17-d`, installed for it. Generated `apps/door/` leftovers from the 423 branch were removed (they failed the format check). No Colima, simulator or USB claim; nothing local running; no local job is DEAD.

## This session (repo-template#328 reply)

- Answered repo-template-ae's hosting survey: every environment is already Workers (static assets), nothing on Pages; evidence from the 8 wrangler.jsonc on origin/develop, not the CF API (no local credential).
- **Waiting on Shyden:** should a ticket be filed for the stale `wrangler pages deploy` comment at `apps/web/commit-stamp.ts:7`? File it (1 pt, P5) unless he says skip.

## Shutdown pushes (2026-12-08)

- `423-privacy-notice` pushed: origin reads `0cb70b31`, same as local (draft PR #1221). Unit there: 4 failed of 15315, the four planned-red `splitAround` tests (the hands-on TODO(shyden) is still open).
- `handover/2026-10-17-d`: this commit, pushed after a prettier fix.
- **The 2026-11-05 `728-probe` stash is still only on this laptop** (`stash@{0}`). It is committed on local branch `backup/728-probe-stash-2026-11-05` (`fb9d8d8d`, diff identical to the stash), but pre-push lint refuses that push: `vitest.coverage-probe.config.ts` is in no tsconfig. It is past the 30-day backup age; dropping it is Shyden's call.

## FIRST: P0 #1224 (Shyden approved "Fix it now", 2026-12-08)

Shyden's ruling (relayed by repo-template-00, 2026-12-08): a merge to `main` NEVER deploys production; production deploys only by hand from a `v*` tag, or as a rollback, behind the `production` reviewer. `.github/workflows/deploy-prod.yml` breaks it (`on: push: branches: [main]`). #1224 (P0, 3 pts, on the board) lifts the pause for this ticket only. Start it before anything else: `git switch develop && git pull && npm ci`, then `git switch -c 1224-prod-from-tag-only`; tests red first (ACs 1 and 2 on the issue), then the workflow change; AC4's environment policy (admit `v*` tags) may need Shyden in the GitHub settings: give exact steps. This session's hands-on hand-over was not used; offer it on #1224 (e.g. the `if:` ref guard).

## PAUSED: all new work stops (Shyden, 2026-12-07, relayed by repo-template-9a)

_"regardless of projects being mid-way, the entire ci process needs to be redone before moving on with anything else."_ Start no new work in product or CI until repo-template hands over the new CI and environments process designed with Shyden. A P0 security fix that can't wait goes to Shyden first. The 2026-12-06 one-main decision (#1219) is being re-planned in that design, so the #288 and #289 ETAs no longer stand.

## Parked

- **#423** (privacy notice, In Progress, draft PR #1221 into develop). The English was approved by Shyden on 2026-12-06: retention "deleted 30 days after launch", AC3 (ICO) dropped, the corrected cookie line, and the headings "How long it is kept" and "Who holds the list". Decisions and sources: issue comment 7450163287. The Indonesian was read back by Google (`docs/translations/2026-12-06-privacy-notice-id.md`).
  - Pushed: b2d6245e (red tests plus the text as data). The red deploy-dev run 47628063517 stopped at build-and-test on the four splitAround tests, as intended, so the deploy and the browser test did not run.
  - **Pushed 2026-12-08 at shutdown:** 0cb70b31 (the page renders the notice; unused COPY_EN.privacy headings removed). The **hands-on section is open**: `apps/site/src/split-around.ts` at `TODO(shyden)`. Its body is the 4 lines given in the session. Shyden types them, then I check them.
  - After that: push a scratch branch with the old view and without site.test's heading change, and dispatch deploy-dev on it to see `tests/site/privacy.spec.ts` fail by name. Then push the branch and take it through CI to merge. AC5 (the form's link) waits on #344.
- **#1219** (adopt the release process, P2, 8 pts): paused. The new CI and environments design is approved (repo-template `docs/superpowers/specs/2026-12-07-ci-and-environments-design.md`, d19f587). Rollout order: shyden-labs/ci, then shyden.co.uk as the pilot, then Yawelo. Rewrite the ACs from that spec when Yawelo's turn comes. Copy from repo-template tag v0.1.0 (26e1adc, read back 2026-12-08); first release here is v0.1.0 (versions start at 0); add this repo to ~/.claude/one-main-repos.json when it switches. Blocked by repo-template#292 (open until a Dependabot auto-merge, Shyden's "Require lockfile" policy and deleting its develop) and shyden.co.uk#1419 (the pilot). repo-template-00 messages when each lands.
- **#1220** (wrangler 4.171.0, P2, 1 pt): filed, not started.
- **#1222** (drop the retired CF Access headers from deploy-dev, P2, 2 pts): filed 2026-12-07, blocked by #1219.
- Sent repo-template-9a the 4 CI-design facts and the full services list (2026-12-07). It recorded the build-once blockers for our rollout turn: MEDIA_ORIGIN is baked into the site (apps/site/src/media.ts:14), and TEST serves a separate holding build (scripts/holding-dev.ts).
- **#1186**: #275 is superseded. verify-prod's checks become this repo's own Playwright `@smoke` tests. Now blocked by #1219.

## Paid items ruled (Shyden, 2026-12-07)

- **Workers Paid NOT approved:** the game stays on the Workers Free plan. **#1223** (P3, 5 pts) reworks server replay to fit Free and rewrites the spec's three Workers Paid mentions (`2026-10-01-yawelo-idle-design.md:279`, `:522`, §15 risk). It blocks #250 and #253. Approved: the Steam fee, the Sparked Host mailbox and the domain renewals.

## Parked for Shyden

- #1190 phone width 390×844 (resize the Chrome window by hand). #425 AC4, #1068 AC8, #1078 AC5, #1152 AC4 (next release).
- #956: shut after the next weekly npm Dependabot run and a green daily (after 2026-12-10).
- #992 and #993 wait on playwright-devices#7 and #16.

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb, file `.superpowers/road-to-launch.v96.html` was v96; v97 (`.superpowers/road-to-launch.v97.html`, "Past updates (46)"). Next: v98.

## Resume steps

1. `ListAgents`; read peer messages. Then P0 #1224 (above), which Shyden approved despite the pause. Otherwise, while the CI pause holds, do nothing but answer messages.
2. Once it lifts: `board-next.ts`, then finish #423 from "Parked" above.
