# Handover: Yawelo Idle

**Written:** 2026-12-18 17:05 WIB by session yawelo-idle-5e (fully auto). Work branch `423-privacy-notice-2` (draft PR #1248). One checkout only (`git switch -c`; after a switch whose lockfile differs, run `npm ci`). No Colima, simulator or USB claim. Outside wait: deploy-dev run 50270515487 on scratch branch `423-scratch-worker-red` (c97e27be: step 1 plus the Worker test only).

Shyden's answers (2026-12-18, after /clear): the CI pause is **lifted**: work by board Priority on the current develop-based CI; #1219 (the move to the new CI) follows once shyden.co.uk#1419's pilot lands. Production's "Allow administrators to bypass" is **off** (read back `can_admins_bypass: false`). He removes `~/.claude/allow-non-p0-defect-once` himself. repo-template-6e will message when #390, #382 and v0.3.2 are done: implement it at once.

## #423: restarted after a TDD slip

PR #1221 was closed: its browser test (`tests/site/privacy.spec.ts`) runs only in deploy-dev's site-smoke and was never seen red before the page code. Fresh branch `423-privacy-notice-2`:

1. 0692a0b4: browser test + approved text as data. READ RED: deploy-dev run 50266410830, site-smoke failed both privacy tests on chromium, firefox, webkit, msedge (8 of 48) at `locator('h2')`; commented on #1248.
2. 0091f5e4 (pushed): unit tests. READ RED on #1248's CI run 50269282491: 8 by name (splitAround 6, legal shape 2). The Worker test in `apps/site/test/site.test.ts` never ran there (build-and-test stops at the unit step), so scratch branch `423-scratch-worker-red` holds step 1 + that test alone; deploy-dev run 50270515487 must show "the en/id privacy page says which text governs" failing in the Worker step. Then delete the scratch branch.
3. Then the code, written new: `splitAround` (indexOf + second-occurrence check), `Privacy.astro` renders intro + h2 sections as `<p data-legal-text>`, linking `supportLink` to `pagePath(locale, 'support')`; drop `soon` and `requestCounts` from `LegalText` and LEGAL; drop the unused `COPY_EN.privacy` headings (collected…noCookies); `packages/ui/src/i18n/review.ts` source `site-copy:privacy.soon` → `site-copy:LEGAL.id.privacy`. Mutate once, put back.
4. AC5 (the form links to the notice) is circular with #344 (which waits on #423 and already requires the link in its AC1): ask Shyden whether to move AC5 to #344.

## Resume steps

1. `ListAgents`; read peer messages (repo-template-6e's release message wins over everything).
2. Read run 50266410830's site-smoke log for the two privacy tests failing by name; then `git push` 0091f5e4 and read PR #1248's reds; then the code.
3. Dependabot PRs: merge each when green, one at a time (each develop merge deploys DEV). #1240: I pushed b6eb1dcd (`npm dedupe vite`: one copy, 8.4.4; the two copies' types broke apps/web/vite.config.ts) and bb53b963 (notices). #1231: MERGED 18711209. #1225, #1227, #1229, #1230: updated with GitHub's Update branch 16:55 WIB (Dependabot ignored the App's rebase comments). A stash from #1231's branch (`stash@{0}`, the same notices change, now merged) is left.
4. Next by board after #423: #1244 (P0). Lead posted on the ticket: the AC5 group's first case takes 47 ms alone against 15–20 ms for the rest (warm-up). AC1's sampled runs still to do: the first attempt (a looping script) was stopped at 17:00 WIB before any run, because the hook locked the whole script and held up repo-template's release push. Rerun as one Bash call per run, sampling around each.

## Parked (unchanged)

#1219 (blocked by shyden.co.uk#1419), #1220, #1222, #1186, #1223, #1190, #992/#993, #1224 AC5 (after the next merge to main).

## Progress page

https://claude.ai/artifact/KcGNj2UbzSdtcGjvyzMCyb. It's public, so edits need `shared_live: "public"` and the artifact title. The "What's new" block sits near line 96, before `<details class="history">`.
