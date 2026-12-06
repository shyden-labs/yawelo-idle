# Handover: Yawelo Idle

**Written:** 2026-12-06 09:00 WIB, session `yawelo-idle-e4`. Main checkout on `handover/2026-10-17-d`. No worktrees besides the main one; local branches: develop, main, this handover branch. No Colima, simulator or USB claim; nothing local running; no local job is DEAD. Chrome tabs I opened are all closed.

## Done this session

- **#1216** (filed from playwright-devices-d5's census): prettier 3.10.2, PR #1217 → 45c8cdcb; deploy-dev 47585335757 all green. Closed.
- Dependabot **#1215** merged (640397ca); #1207 had been superseded.
- **#1186** AC4: PR #1205 merged (e19b783b). AC1–AC3 are **blocked by shyden-labs/repo-template#275** (Shyden: consistency through the template, no duplication). The template's smoke gains status, media and byte-compare checks covering all of verify-prod.ts (six points sent; ETA 2026-12-10). Adopt it when repo-template-9a says it has landed, then retire the duplicated verify-prod checks. Board: Todo.
- **#1188** closed: 0 errors on all 7 versions of `yawelo-idle-site-dev` over 24 h (read in the Yawelo profile).
- **#343** closed: dev Buttondown account `yawelo-dev`, "Yawelo Idle (dev)", yaweloidle+dev@gmail.com, tracking off. AC2 per #635, with Shyden ruling an 18+ box: **#344 AC1 changed from 13 to 18**; **#1218** filed (P3, 3 pts) to read PP 33/2026's official text **before 16 Jan 2027**.
- **#1166**: Shyden said the promo soundtrack is music only, no speech. Sent to shyden-co-uk-7d. The size question is settled (1,773,496 B is the intended re-encode).
- **#1190** AC4: desktop 1200×828 measured, en and id, pass (comment 7449591107). **Phone width NOT measured**: `resize_window` does nothing on Shyden's Chrome window (outer stays 1200×828). Shyden chose screenshots through his own Chrome and dev-signin; **no Cloudflare member was added**.

## Open work, in order

1. `node scripts/board-next.ts PVT_kwDOEOcG584BlRWb "Yawelo Idle Stories"` → **#423** (P0): the site's privacy notice for the launch list.
2. #1190: measure 390×844 (en and id). Ask Shyden to resize that Chrome window by hand, or use another real-browser route he approves.
3. #1186: when repo-template#275 lands (messages from repo-template-9a).

## Parked for Shyden

- #1190 phone width (above). #425 AC4, #1068 AC8, #1078 AC5, #1152 AC4 (next release) as before.
- #956: shut after the next weekly npm Dependabot run and a green daily (after 2026-12-10).
- #992 and #993 wait on playwright-devices#7 and #16 (streak 1 of 5; ETA waits on Shyden's ruling there).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb, file `.superpowers/road-to-launch.v95.html` ("Past updates (44)"). Next: v96 with the toggle at 45.

## Resume steps

1. `ListAgents`; `board-next.ts`; read peer messages.
2. Work "Open work, in order" from the top.
