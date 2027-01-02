import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * Where the desktop shell serves the game from (#256): its own `app://`
 * scheme, never `file://` (Electron security checklist item 18). Pure, so
 * the unit suite checks it without starting Electron.
 */

/** The scheme the shell registers. */
export const SCHEME = 'app';

/** The one host it answers for. */
export const HOST = 'yawelo';

/** The game's origin in the shell. */
export const ORIGIN = `${SCHEME}://${HOST}`;

/** The page the window opens: the game, as the web build serves it. */
export const START_URL = `${ORIGIN}/play/game/`;

/**
 * The game's Content Security Policy in the shell (checklist item 7): the
 * web game's (apps/web/worker/policy.ts) without Cloudflare's analytics
 * beacon, which the shell never loads, and with forms sent nowhere.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

/** Whether a URL belongs to the shell's own origin. */
export function isAppUrl(url: string): boolean {
  const parsed = URL.parse(url);
  return (
    parsed !== null &&
    parsed.protocol === `${SCHEME}:` &&
    parsed.host === HOST &&
    parsed.username === '' &&
    parsed.password === ''
  );
}

/**
 * The file under `root` that answers `url`, or `null` when the URL is not
 * the shell's origin or would reach outside `root`.
 */
export function assetPath(root: string, url: string): string | null {
  if (!isAppUrl(url)) return null;
  // isAppUrl has parsed it, so this parse succeeds.
  const { pathname } = new URL(url);
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  // A decoded backslash or NUL is never part of a game file's name.
  if (path.includes('\\') || path.includes('\0')) return null;
  const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
  const inside = relative(root, file);
  const climbs = inside === '..' || inside.startsWith(`..${sep}`);
  if (inside === '' || climbs || isAbsolute(inside)) {
    return null;
  }
  return file;
}
