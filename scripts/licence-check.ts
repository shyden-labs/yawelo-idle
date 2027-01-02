import { readFileSync } from 'node:fs';
import { shippedPackages, type Lockfile } from './third-party-notices.ts';

/**
 * Judges every package in package-lock.json against the licence rule (#464,
 * #1571; Shyden 2026-10-07, 2026-11-09 and 2026-12-07): only a licence known
 * to clash with ours is refused, and GPL, AGPL and SSPL do, for anything our
 * code links, imports, bundles or ships, so they are refused in both tiers.
 * MPL and LGPL may ship, meeting their terms (THIRD-PARTY-NOTICES.md carries
 * each one's source link). A missing, blank or unreadable licence is allowed
 * ("innocent until proven guilty") and named as unknown, to be looked at.
 * The tier comes from npm: a package it does not mark `dev` ships.
 */

/** Licence families that clash with ours: every version and suffix. */
const CLASHING = /^(A?GPL|SSPL)-/;

/** Whether a package ships to players or only builds and tests the game. */
export type Tier = 'shipped' | 'build';

/** A licence's judgement, with the reason when it is not plainly allowed. */
export type Judgement =
  { outcome: 'allowed' } | { outcome: 'unknown' | 'refused'; reason: string };

const IDENTIFIER = /^[A-Za-z0-9.+-]+$/;
const OPERATORS = new Set(['AND', 'OR', 'WITH']);

/**
 * Whether an SPDX expression can be taken without a clashing licence. It reads
 * identifiers joined by AND and OR, with brackets; AND binds tighter than OR.
 * An OR needs one such branch, an AND needs every part. Anything else (a
 * WITH exception, a slash, a lowercase operator, an unbalanced bracket)
 * throws, so it is named as unknown rather than guessed at.
 */
function satisfied(license: string): boolean {
  const tokens = license.match(/\(|\)|[^\s()]+/g) ?? [];
  let at = 0;
  const unreadable = (): never => {
    throw new Error('unreadable');
  };

  const atom = (): boolean => {
    const token = tokens[at];
    at += 1;
    if (token === '(') {
      const inner = either();
      if (tokens[at] !== ')') unreadable();
      at += 1;
      return inner;
    }
    if (token === undefined || !IDENTIFIER.test(token) || OPERATORS.has(token))
      return unreadable();
    return !CLASHING.test(token);
  };

  // Every part is read, never cut short, so a malformed later part still
  // makes the whole expression unreadable.
  const join = (word: string, part: () => boolean, all: boolean) => {
    const results = [part()];
    while (tokens[at] === word) {
      at += 1;
      results.push(part());
    }
    return all ? results.every(Boolean) : results.some(Boolean);
  };
  const both = () => join('AND', atom, true);
  const either = (): boolean => join('OR', both, false);

  const result = either();
  if (at !== tokens.length) unreadable();
  return result;
}

/** Whether a licence is allowed, refused, or unknown and so allowed. */
export function judge(license: string | undefined): Judgement {
  if (license === undefined || license.trim() === '')
    return { outcome: 'unknown', reason: 'it has no licence' };
  let passes: boolean;
  try {
    passes = satisfied(license);
  } catch {
    return { outcome: 'unknown', reason: `cannot read licence "${license}"` };
  }
  return passes
    ? { outcome: 'allowed' }
    : {
        outcome: 'refused',
        reason: 'GPL, AGPL and SSPL clash with our licence',
      };
}

/** A package whose licence is refused or unknown, and why. */
export interface Finding {
  name: string;
  version: string;
  license: string;
  tier: Tier;
  reason: string;
}

const NODE_MODULES = 'node_modules/';

/** Judges every third-party package in the lockfile; workspaces are ours. */
export function checkLicences(lock: Lockfile): {
  judged: number;
  refused: Finding[];
  unknown: Finding[];
} {
  const shipped = new Set(shippedPackages(lock).map((p) => p.path));
  const refused: Finding[] = [];
  const unknown: Finding[] = [];
  let judged = 0;
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path.includes(NODE_MODULES) || entry.link === true) continue;
    judged += 1;
    const judgement = judge(entry.license);
    if (judgement.outcome === 'allowed') continue;
    (judgement.outcome === 'refused' ? refused : unknown).push({
      name: path.slice(path.lastIndexOf(NODE_MODULES) + NODE_MODULES.length),
      version: entry.version ?? '(no version)',
      license: entry.license ?? '(none)',
      tier: shipped.has(path) ? 'shipped' : 'build',
      reason: judgement.reason,
    });
  }
  return { judged, refused, unknown };
}

/** One line per finding, for a test message or the terminal. */
export function describeFindings(findings: readonly Finding[]): string {
  return findings
    .map((f) => `${f.name} ${f.version} (${f.license}, ${f.tier}): ${f.reason}`)
    .join('\n');
}

if (import.meta.main) {
  const lock = JSON.parse(
    readFileSync('package-lock.json', 'utf8'),
  ) as Lockfile;
  const { judged, refused, unknown } = checkLicences(lock);
  if (unknown.length > 0)
    console.log(`allowed, but look at each:\n${describeFindings(unknown)}`);
  if (refused.length > 0) {
    console.error(describeFindings(refused));
    process.exitCode = 1;
  }
  console.log(
    `licences: ${String(judged)} packages judged, ${String(refused.length)} refused, ${String(unknown.length)} unknown`,
  );
}
