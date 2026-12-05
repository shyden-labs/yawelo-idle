# Handover: Yawelo Idle

**Written:** 2026-12-06 06:42 WIB, session `yawelo-idle-e4`, while Shyden is AFK (carry on by Priority, park his decisions). Main checkout on `handover/2026-10-17-d`. develop at **c03049e4**. No Colima, simulator or USB claim; nothing local running; no local job is DEAD. Worktrees: only `../yawelo-idle-1186`.

## This session

- Dependabot #1207 was closed by Dependabot (superseded). Its replacement **#1215** (eslint-plugin-astro, astro, svelte-check) was brought up to date with develop; CI was running on the new head 5f5ebf62. Merge when every check is green on that head.
- **#1186**: develop merged into the branch (53a87eb1), unit suite green locally (239 files, 15,307 tests), pushed, PR #1205 marked ready (AC4 only; Refs, the ticket stays open). Finding posted on the ticket: TEST's `verify` job and PROD's verify step already run `scripts/verify-prod.ts` after each deploy, covering everything AC1/AC2 list and more; repo-template's smoke.yml has no 404 or video check. Route question parked for Shyden: (a) verify-prod is the smoke (rename/move jobs, no new script; recommended) or (b) copy smoke.yml and extend it. AC3 waits on the same answer.
- Progress page v94 published (06:42 WIB, "Past updates (43)").

## Open work, in order

1. **#1215**: read checks on its head; merge (squash, `--match-head-commit` from a file) if green.
2. **#1205**: merge when CI is green on 53a87eb1 (or its later head).
3. **#1186** AC1–AC3: wait for Shyden's (a)/(b) answer (comment on the ticket).
4. **#1188** (P0) AC3: needs Chrome (Yawelo profile): Non-Prod → `yawelo-idle-site-dev` → Observability, 24 h of 0 errors.
5. Then `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"` (it names #343, whose last AC is Shyden's).

## Parked for Shyden

- **#1186 route** (a) or (b), above.
- **Promo video soundtrack** (shyden-co-uk-7d, shyden.co.uk#1359): music only, no speech? Also the live file (1,773,496 B) is not the 2,930,881 B file #1166 records.
- **#1190 AC4**: add yaweloidle@gmail.com as a member of the Shyden Labs Cloudflare account; then screenshots of dev.yaweloidle.com.
- **#1188 AC3**: connect Chrome (Yawelo profile).
- #343 AC3, #425 AC4, #1068 AC8, #1078 AC5, #1152 AC4 as before.
- #956: shut once the next weekly npm Dependabot run succeeds and the daily is green (after 2026-12-10).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb, file `.superpowers/road-to-launch.v94.html`. Next: v95 with the toggle at 44.

## Resume steps

1. `ListAgents`; `board-next.ts`; read peer messages.
2. Work "Open work, in order" from the top.
