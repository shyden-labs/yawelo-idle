import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Generates THIRD-PARTY-NOTICES.md from the lockfile (#26 AC11).
 *
 * Every package in the production dependency closure of a workspace is
 * listed with its version and licence, followed by each distinct LICENSE
 * and NOTICE text verbatim. Identical texts are printed once, with the
 * packages they cover. Run `npm run notices` after any dependency change; a
 * unit test fails while the committed file differs from this output.
 */

export interface LockPackage {
  version?: string;
  license?: string;
  /** npm's mark for a package that only build and test tools need. */
  dev?: boolean;
  /** A workspace symlink: our own code, not a third-party package. */
  link?: boolean;
  /** Where npm fetched the package from: its published source. */
  resolved?: string;
}

export interface Lockfile {
  packages: Record<string, LockPackage>;
}

export interface Bundled {
  name: string;
  version: string;
  license: string;
  /** The package's lockfile key, which is also its path from the repo root. */
  path: string;
  /** Where to get its source, when its licence asks for that. */
  source?: string;
}

/** One package in the notices' list, with its source link when it has one. */
export function packageLine(pkg: Bundled): string {
  const line = `- \`${pkg.name}\` ${pkg.version} (${pkg.license})`;
  return pkg.source === undefined ? line : `${line}; source: ${pkg.source}`;
}

/**
 * Licences whose terms ask that recipients be told how to get the source
 * (MPL-2.0 s3.2a, LGPL-2.1 s6, LGPL-3.0 s4d), and LGPL-3.0, whose s4b also
 * asks for the GNU GPL text, which no shipped package brings.
 */
const NEEDS_SOURCE = /(^|[\s(])(MPL|LGPL)-/;
const NEEDS_GPL_TEXT = /(^|[\s(])LGPL-3/;

const FILE_PATTERNS = {
  licence: /^licen[cs]e(\.(md|txt))?$/i,
  notice: /^notice(\.(md|txt))?$/i,
} as const;

/**
 * The licence or notice file among a package's file names, matched without
 * regard to case. Asking the filesystem for `LICENSE.md` finds `license.md`
 * on macOS and not on Linux: `ms` 2.0.0 ships `license.md`, and CI failed on
 * exactly that. Candidates are sorted (no extension, then .md, then .txt,
 * then by name), because directory listing order differs between
 * filesystems too.
 */
export function pickFile(
  names: readonly string[],
  kind: keyof typeof FILE_PATTERNS,
): string | undefined {
  const rank = (name: string) =>
    name.includes('.') ? (/\.md$/i.test(name) ? 1 : 2) : 0;
  return names
    .filter((name) => FILE_PATTERNS[kind].test(name))
    .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))[0];
}

const NODE_MODULES = 'node_modules/';

/**
 * Every third-party package npm does not mark `dev`: the production closure
 * of all the workspaces, read from the lockfile rather than listed (#464).
 */
export function shippedPackages(lock: Lockfile): Bundled[] {
  const shipped: Bundled[] = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path.includes(NODE_MODULES)) continue;
    if (entry.dev === true || entry.link === true) continue;
    if (entry.version === undefined)
      throw new Error(`${path} has no version in package-lock.json`);
    // An undeclared licence may ship (#1571): the licence check names it.
    const license = entry.license ?? 'no licence declared';
    const pkg: Bundled = {
      name: path.slice(path.lastIndexOf(NODE_MODULES) + NODE_MODULES.length),
      version: entry.version,
      license,
      path,
    };
    if (NEEDS_GPL_TEXT.test(license))
      throw new Error(
        `${path} ships under ${license}, whose terms (s4b) need the GNU GPL text in THIRD-PARTY-NOTICES.md: supply it by hand`,
      );
    if (NEEDS_SOURCE.test(license)) {
      if (entry.resolved === undefined)
        throw new Error(
          `${path} ships under ${license}, whose terms need a source link: it has no resolved URL in package-lock.json`,
        );
      pkg.source = entry.resolved;
    }
    shipped.push(pkg);
  }
  return shipped.sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en') ||
      a.version.localeCompare(b.version, 'en'),
  );
}

function readText(
  root: string,
  path: string,
  kind: keyof typeof FILE_PATTERNS,
): string | undefined {
  const file = pickFile(readdirSync(join(root, path)), kind);
  if (file === undefined) return undefined;
  return readFileSync(join(root, path, file), 'utf8')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/** A code fence longer than any backtick run inside the text. */
function fence(text: string): string {
  const longest = Math.max(
    0,
    ...[...text.matchAll(/`+/g)].map((m) => m[0].length),
  );
  return '`'.repeat(Math.max(3, longest + 1));
}

export function renderNotices(lock: Lockfile, root: string): string {
  const packages = shippedPackages(lock);
  const texts = new Map<string, string[]>();
  for (const pkg of packages) {
    const licence = readText(root, pkg.path, 'licence');
    if (licence === undefined) {
      throw new Error(
        `${pkg.name} ships no LICENSE file; supply its licence text by hand`,
      );
    }
    const notice = readText(root, pkg.path, 'notice');
    for (const text of notice === undefined ? [licence] : [licence, notice]) {
      texts.set(text, [...(texts.get(text) ?? []), pkg.name]);
    }
  }

  const lines = [
    '# Third-party notices',
    '',
    'Generated by `npm run notices` from package-lock.json. Do not edit by hand.',
    '',
    'The production dependency closure of every Yawelo Idle workspace, as npm',
    'records it. A bundler may leave some of these out; listing',
    'the whole closure errs on the side of attribution. Each licence and NOTICE',
    'text they ship follows the list, printed once with the packages it covers.',
    '',
    '## Packages',
    '',
    ...packages.map(packageLine),
    '',
    '## Licence and notice texts',
  ];
  let index = 0;
  for (const [text, names] of texts) {
    index += 1;
    const f = fence(text);
    lines.push(
      '',
      `### Text ${String(index)}`,
      '',
      `Covers: ${names.map((n) => `\`${n}\``).join(', ')}.`,
      '',
      `${f}text`,
      text,
      f,
    );
  }
  return `${lines.join('\n')}\n`;
}

if (import.meta.main) {
  const lock = JSON.parse(
    readFileSync('package-lock.json', 'utf8'),
  ) as Lockfile;
  writeFileSync('THIRD-PARTY-NOTICES.md', renderNotices(lock, '.'));
}
