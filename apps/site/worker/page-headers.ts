/**
 * The production roadmap pages' headers (#425 AC7). Those two pages run the
 * Worker first (apps/site/cloudflare.config.ts), so the coming-soon page's
 * `_headers` file does not set them: the Worker does, with the same policy
 * plus `connect-src 'self'` for the board's data and its live socket. Both
 * admit the visit counter's beacon, which the page adds itself (#1567).
 */
import { LOCALES, pagePath } from '../src/i18n';

const ROADMAP_PAGES: ReadonlySet<string> = new Set(
  LOCALES.map((locale) => pagePath(locale, 'roadmap')),
);

const ROADMAP_PAGE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js; style-src 'self'; img-src 'self'; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy':
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
};

/** `answer` with the roadmap page's headers when `pathname` is one; any other answer as it came. */
export function withPageHeaders(pathname: string, answer: Response): Response {
  if (!ROADMAP_PAGES.has(pathname)) return answer;
  const page = new Response(answer.body, answer);
  for (const [name, value] of Object.entries(ROADMAP_PAGE_HEADERS))
    page.headers.set(name, value);
  return page;
}
