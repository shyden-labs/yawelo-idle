# Handover: Yawelo Idle

**Written:** 2026-12-14 15:16 WIB, for Shyden's laptop shutdown (relayed by repo-template-2a; 05:23 WIB text re-checked, nothing changed since). Shyden has not written to this session since 2026-12-11, so the hands-on question and the handover questions are still unasked: ask them first. Since then: P0 #1237 filed (Node 26.15.0) and the Hands-On README card request queued; no code changed. All commits are local on `handover/2026-10-17-d` (5 unpushed, be9a006c to HEAD; last pushed is be9a006c^), working tree clean. One checkout only (branches by `git switch -c` here, no worktrees; after a switch whose lockfile differs, `npm ci` and remove stale build folders by name). No Colima, simulator or USB claim; nothing local running; no local job is DEAD. External waits: none of ours running in CI.

## FIRST: P0 #1233 css-what advisories (Shyden approved "Start it now", 2026-12-10)

Three moderate advisories published 2026-12-10 (GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff), fixed in css-what 8.1.0. Path: apps/site > astro 7.4.14 > svgo 4.1.0 (latest, asks css-what ^7, css-select ^6) > css-what 7.0.0. They fail build-and-test's "Audit" step on every PR, #1232 included (#1224 is linked as blocked by #1233). Fix by npm `overrides` (`"css-what": "8.1.0"`), test red first (AC1: no css-what below 8.1.0 in package-lock.json), then build the site and run unit. ShyDesk did the same (shyden-labs/shydesk#379; 9 of 9 cheerio selector checks passed on 8.1.0); we go through svgo, so measure svgo on 8 here. File the AC4 follow-up (drop the override once svgo takes 8.1.0). Steps: `git switch develop && git pull && npm ci && git switch -c 1233-css-what-override`. Hands-on: the override line is a mechanical dependency edit, but a real code change may come up; offer it at level 1.

## P0 #1224 (2026-12-10)

- Branch `1224-prod-from-tag-only`, PR #1232 into develop, head 2ec173d9 (pushed, read back with ls-remote). Red tests 7950e86c and 1bd574c0, each seen failing first; code 461852cb and 2ec173d9; unit 15312 of 15312 passed locally.
- `deploy-prod.yml`: `workflow_dispatch` only. A new `tag-only` job (no environment) refuses, by name, any ref but a `v*` tag and any tag whose commit is not on `main` (GitHub's compare API must say `identical` or `behind`). `deploy` has `if: startsWith(github.ref, 'refs/tags/v')`. Rollback is unchanged (dispatch from main).
- **AC4 is Shyden's:** the App gets 403 on deployment-branch-policies. Steps: Settings > Environments > production > Deployment branches and tags > Add deployment branch or tag rule > Ref type **Tag**, pattern `v*` > Add rule. Keep `main` (rollback runs from it). Then read back: `gh api repos/shyden-labs/yawelo-idle/environments/production/deployment-branch-policies`.
- **Suggested to Shyden (not an AC):** a ruleset protecting `refs/tags/v*` (only he or the App creates them; no update or delete). repo-template v0.2.0's `--release-app` now covers creation (see #1219 below), so it comes with #1219.
- CI on 2ec173d9: every check passed except build-and-test, which failed only at the audit step (#1233). After #1233 merges: update the branch, read CI by name, merge.
- AC5 after merge: read the Actions run list after the next merge to main (no deploy-prod run), and dispatch deploy-prod on a branch to see `tag-only` refuse it by name.
- Removed stale generated `apps/dev-hosts/` (retired by #1043); it failed the pre-push format check.
- Clean-up pass done 2026-12-10 (logged in reference-cleanup.md). On Shyden's word the 728-probe stash and `backup/728-probe-stash-2026-11-05` are deleted.

## P0 #1237 Node 26.15.0 (filed 2026-12-13 on hands-on-9c's report; not started)

26.15.0 is a security release (nodejs.org, 2026-12-07); we pin 26.13.1 in `docker/node/Dockerfile:1` and `tests/unit/node-version.test.ts:57-58` (comments in `ci-node-cache.test.ts`). Estimate 2, P0, Todo, blocked by #1233. Test red first, move every pin in one PR, close Dependabot #1226 (26.14.0). Ask Shyden before starting (pause rule: a P0 goes to him first). Tell hands-on-9c the PR link and when it merges.

## Carried over

- **Hands-On player card in the README** (asked by hands-on-9c, 2026-12-12; it says Shyden approved it for every project, shyden-labs/hands-on#5): put this exact line just under the README title, on its own ticket and PR: `[![Shyden's coding progress](https://shyden-labs.github.io/hands-on/card.svg)](https://progress.shyden.co.uk)`. Not started: confirm with Shyden first (the 2026-12-07 pause still stands), and it can only merge after #1233. Message hands-on-9c with the PR link when it opens and again when it merges.

- repo-template#328 hosting reply was sent. Still waiting on Shyden: file a ticket for the stale `wrangler pages deploy` comment at `apps/web/commit-stamp.ts:7` (1 pt, P5) unless he says skip.

## Shutdown pushes (2026-12-08)

- `423-privacy-notice` pushed: origin reads `0cb70b31`, same as local (draft PR #1221). Unit there: 4 failed of 15315, the four planned-red `splitAround` tests (the hands-on TODO(shyden) is still open).
- `handover/2026-10-17-d`: this commit, pushed after a prettier fix.

## PAUSED: all new work stops (Shyden, 2026-12-07, relayed by repo-template-9a)

_"regardless of projects being mid-way, the entire ci process needs to be redone before moving on with anything else."_ Start no new work in product or CI until repo-template hands over the new CI and environments process designed with Shyden. A P0 security fix that can't wait goes to Shyden first. The 2026-12-06 one-main decision (#1219) is being re-planned in that design, so the #288 and #289 ETAs no longer stand.

## Parked

- **#423** (privacy notice, In Progress, draft PR #1221 into develop). The English was approved by Shyden on 2026-12-06: retention "deleted 30 days after launch", AC3 (ICO) dropped, the corrected cookie line, and the headings "How long it is kept" and "Who holds the list". Decisions and sources: issue comment 7450163287. The Indonesian was read back by Google (`docs/translations/2026-12-06-privacy-notice-id.md`).
  - Pushed: b2d6245e (red tests plus the text as data). The red deploy-dev run 47628063517 stopped at build-and-test on the four splitAround tests, as intended, so the deploy and the browser test did not run.
  - **Pushed 2026-12-08 at shutdown:** 0cb70b31 (the page renders the notice; unused COPY_EN.privacy headings removed). The **hands-on section is open**: `apps/site/src/split-around.ts` at `TODO(shyden)`. Its body is the 4 lines given in the session. Shyden types them, then I check them.
  - After that: push a scratch branch with the old view and without site.test's heading change, and dispatch deploy-dev on it to see `tests/site/privacy.spec.ts` fail by name. Then push the branch and take it through CI to merge. AC5 (the form's link) waits on #344.
- **#1219** (adopt the release process, P2, 8 pts): paused. The new CI and environments design is approved (repo-template `docs/superpowers/specs/2026-12-07-ci-and-environments-design.md`, d19f587). Rollout order: shyden-labs/ci, then shyden.co.uk as the pilot, then Yawelo. Rewrite the ACs from that spec when Yawelo's turn comes. Copy from repo-template's newest release at our turn, following its `docs/adopting.md` (v0.2.0, b31bb41a, read back 2026-12-11). v0.2.0 makes `scripts/repo-setup.ts` need `--release-app <our App's ID>`, so only our App makes `v*` tags (repo-template#337, still open); repo-template-ce also says `build-release.yml` now returns `artifact-id` in place of `artifact-name` (not checked). First release here is v0.1.0 (versions start at 0); add this repo to ~/.claude/one-main-repos.json when it switches. Blocked by repo-template#292 (open until a Dependabot auto-merge, Shyden's "Require lockfile" policy and deleting its develop) and shyden.co.uk#1419 (the pilot). repo-template-00 messages when each lands.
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

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb, updated 2026-12-14 05:23 WIB in place (live version 1797200679-2d30; 49 past updates). No local copy: read the live page before any whole-page publish; edit_version needs none.

## Resume steps

1. `ListAgents`; read peer messages.
2. P0 #1233 (above), then update #1232's branch, read CI by name and merge #1224's PR. Give Shyden the AC4 environment steps again if the `v*` rule is not there (read back first). Both P0s were approved despite the pause.
3. Otherwise, while the CI pause holds, only answer messages. Once it lifts: `board-next.ts`, then finish #423 from "Parked".
