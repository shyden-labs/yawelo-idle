# Handover: Yawelo Idle

**Written:** 2026-11-29 14:39 WIB, session `yawelo-idle-a7`. Branch `handover/2026-10-17-d`. develop at 6c26d90b (#1165). main at e9345241. No Colima, simulator or USB claim held.

## Shyden's rulings today

- The public roadmap comes before everything else (via repo-template-71). #425, #426, #457, #759 and #1068 raised to P0 (AskUserQuestion, read back). Redesign first, then release: #1068 blocks #759; #1149 blocks #1068 (its device run, AC6).
- New promo video (#1166, P0): the first file was held for a remake; the remake (`~/Downloads/gemini_generated_video_beb6481b.mp4`) is checked and on the branch.

## In flight

- **#1166**, branch `media/1166-new-promo`, worktree `../yawelo-idle-1166`, head 1fba12cc, **PR #1167**, CI running. **Do not merge until Shyden has uploaded the three files to both R2 buckets and purged the cache** (steps on #1166, comment 7252213585): the dev verify compares the served files byte for byte. Then `curl -sI` each of the six addresses (expect mp4 1,773,496, webm 1,628,337, poster 51,330, no `HIT`), merge, and message **shyden-co-uk-ff** (its #1359 waits) and **repo-template-71** with the URLs and sizes, dev-media and media separately.
- **#343**: AC2 merged (#1165). Open for AC3, Shyden's Buttondown steps.

## Resume steps

1. `ListAgents`. `~/.claude/scripts/pr-verdict.sh 1167` in the background (it can return mid-run: re-read).
2. Once Shyden says the upload is done: read back the six addresses, merge #1167 on its verified head, shut the ticket by hand with the evidence, remove the worktree and branches, and message the two sessions.
3. Roadmap chain (P0): re-scope #425 and #426 to today's reality (their ACs still name yawelo-idle.shyden.co.uk and the old account; production is now yaweloidle.com in Yawelo's own account, with `deploy-prod.yml` and `rollback-prod.yml` deploying only the holding page). Then the production site Worker with the Roadmap Durable Object, #457, and #759's security review and Shyden's steps. #1068 still needs Shyden's look on dev (AC8) and the device run after #1149.

## Parked for Shyden

- #1166: upload the three files and purge (steps on the ticket).
- #343 AC3: second Buttondown account (dev list), turn click tracking off on both accounts, a test unsubscribe on dev.
- #1068 AC8: look at the voyage map on dev.
- #1078 AC5: sign in once each in Safari, Firefox and Edge.
- #1152 AC4: read the next release's deploy-prod run, then shut it.

## Devices

#1149 (P0) blocks #992, #993 and now #1068. playwright-devices 0.3.0 says runs leave nothing on the phones; Yawelo doesn't use that package yet.
