/**
 * The game's first Content Security Policy (#123 AC5): the built game needs
 * nothing inline and nothing from another origin. #153 owns the full policy
 * and the other security headers.
 *
 * Its one script from elsewhere is Cloudflare Web Analytics' beacon (#451;
 * website spec W17), which Cloudflare injects at
 * `https://static.cloudflareinsights.com/beacon.min.js/<version>`. The source
 * ends in `/` because a path without one matches that path alone (CSP3),
 * which refuses every versioned URL: measured in Chromium, Firefox and WebKit.
 * The beacon reports to this origin's own `/cdn-cgi/rum` under automatic
 * setup, which `'self'` covers. The page also adds Cloudflare's manual
 * snippet itself (#1567): its exact, unversioned `beacon.min.js`, which
 * reports to `https://cloudflareinsights.com`.
 *
 * One home, read by the Worker that sets it and by scripts/verify-dev.ts,
 * which checks dev serves it; apps/web/test/game.test.ts pins it as a
 * literal, so a change here is a deliberate edit in two places.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
