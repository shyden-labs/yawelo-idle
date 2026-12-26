/**
 * The daily Dependabot check (#458; global rule: nothing we rely on stops
 * silently). A failed Dependabot update shows only on the repository's
 * Dependabot tab, and no pull request looks just like "nothing to update".
 *
 *     GH_TOKEN=… GITHUB_REPOSITORY=owner/name [PLANT_FAILURE=true] \
 *       node scripts/dependabot-check.ts
 *
 * Every ecosystem comes from .github/dependabot.yml, never a list kept here
 * (AC1). Each must have a Dependabot run newer than its interval plus two
 * days, and every run of it in the last interval must have ended `success`
 * or `skipped` (AC2). A weekly scan with nothing to update still leaves a run
 * of its own (AC0, measured 2026-11-10 on #458), so no run ever recorded is a
 * failure. Problems go on one issue for Shyden (scripts/issue-report.ts) and
 * the run goes red. PLANT_FAILURE adds a failed run of the first ecosystem:
 * the planted failure that proves the check speaks (AC3).
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { report, type Outage } from './issue-report.ts';
import { runGh } from './npm-audit.ts';

export interface Ecosystem {
  /** The config's name, e.g. `github-actions`. */
  readonly ecosystem: string;
  readonly directory: string;
  readonly interval: string;
}

export interface DependabotRun {
  /** Dependabot's own ecosystem name, from the run's title. */
  readonly label: string;
  readonly directory: string;
  readonly title: string;
  readonly url: string;
  /** null while the run is still going. */
  readonly conclusion: string | null;
  readonly createdAt: string;
}

/** The issue every Dependabot outage is reported on. */
export const ISSUE_TITLE = 'Dependabot has stopped updating';

/**
 * Each config ecosystem's name in Dependabot's run titles (AC0, measured
 * 2026-11-10). An ecosystem missing here fails the check, naming this table.
 */
export const RUN_LABELS: Readonly<Record<string, string>> = {
  npm: 'npm_and_yarn',
  'github-actions': 'github_actions',
  docker: 'docker',
};

const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_DAYS: Readonly<Record<string, number>> = {
  daily: 1,
  weekly: 7,
  monthly: 31,
};
/** A run may be this late before the ecosystem counts as stopped. */
const GRACE_DAYS = 2;
const PASSING = new Set(['success', 'skipped']);
const UPDATES_PATH = 'dynamic/dependabot/dependabot-updates';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every update in the config, in its order (AC1). */
export function ecosystemsOf(config: string): Ecosystem[] {
  let parsed: unknown;
  try {
    parsed = parse(config);
  } catch (error) {
    throw new Error(
      `.github/dependabot.yml cannot be parsed: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.updates))
    throw new Error('.github/dependabot.yml cannot be parsed: no updates list');
  return parsed.updates.map((update: unknown, index) => {
    const schedule = isRecord(update) ? update.schedule : undefined;
    if (
      !isRecord(update) ||
      typeof update['package-ecosystem'] !== 'string' ||
      typeof update.directory !== 'string' ||
      !isRecord(schedule) ||
      typeof schedule.interval !== 'string'
    )
      throw new Error(
        `.github/dependabot.yml: update ${String(index + 1)} has no package-ecosystem, directory or schedule.interval`,
      );
    return {
      ecosystem: update['package-ecosystem'],
      directory: update.directory,
      interval: schedule.interval,
    };
  });
}

/** `/.` and `/` name the same directory; a scan's title uses the first. */
const normalised = (directory: string): string =>
  directory === '/.' ? '/' : directory.replace(/\/\.$/, '');

/** A Dependabot update run read from the Actions API, or undefined for any other run. */
export function runOf(run: Record<string, unknown>): DependabotRun | undefined {
  if (run.path !== UPDATES_PATH || typeof run.name !== 'string')
    return undefined;
  const match = /^(\S+) in (\S+?)(?: for .*)? - Update #\d+$/.exec(run.name);
  if (match === null) return undefined;
  return {
    label: match[1] ?? '',
    directory: normalised(match[2] ?? ''),
    title: run.name,
    url: String(run.html_url),
    conclusion: typeof run.conclusion === 'string' ? run.conclusion : null,
    createdAt: String(run.created_at),
  };
}

/** A run whose every named package's advisory is closed (#1321). */
function isFixed(title: string, fixed: ReadonlySet<string>): boolean {
  const packages = packagesOf(title);
  return packages.length > 0 && packages.every((name) => fixed.has(name));
}

/** The packages a run's title names after `for`, e.g. `for a, b - Update #1`. */
function packagesOf(title: string): string[] {
  const match = / for (.+) - Update #\d+$/.exec(title);
  return match?.[1] === undefined ? [] : match[1].split(', ');
}

/**
 * The packages that have Dependabot alerts and none still open (#1321), from
 * the pages `gh api --paginate --slurp` returns. A security update fixed by
 * hand leaves its failed run behind, and Dependabot never runs it again.
 */
export function fixedPackages(pages: unknown): Set<string> {
  const unreadable = (why: string): Error =>
    new Error(`Dependabot's alerts cannot be read: ${why}`);
  if (!Array.isArray(pages) || !pages.every((page) => Array.isArray(page)))
    throw unreadable('not a list of pages');
  const closed = new Set<string>();
  const open = new Set<string>();
  for (const alert of (pages as unknown[][]).flat()) {
    const dependency = isRecord(alert) ? alert.dependency : undefined;
    const pkg = isRecord(dependency) ? dependency.package : undefined;
    const name = isRecord(pkg) ? pkg.name : undefined;
    const state = isRecord(alert) ? alert.state : undefined;
    if (typeof name !== 'string' || typeof state !== 'string')
      throw unreadable('an alert has no package name or state');
    (state === 'open' ? open : closed).add(name);
  }
  return new Set([...closed].filter((name) => !open.has(name)));
}

/** One line per problem; none when Dependabot is updating every ecosystem (AC2). */
export function judgeDependabot(
  ecosystems: readonly Ecosystem[],
  runs: readonly DependabotRun[],
  now: Date,
  { fixed = new Set<string>() }: { fixed?: ReadonlySet<string> } = {},
): string[] {
  return ecosystems.flatMap((each) => {
    const name = `${each.ecosystem} in ${each.directory}`;
    const label = RUN_LABELS[each.ecosystem];
    if (label === undefined)
      return [
        `${name}: no known Dependabot run name for this ecosystem; add it to RUN_LABELS in scripts/dependabot-check.ts`,
      ];
    const days = INTERVAL_DAYS[each.interval];
    if (days === undefined)
      return [
        `${name}: interval ${each.interval} is not daily, weekly or monthly`,
      ];
    const mine = runs.filter(
      (run) => run.label === label && run.directory === each.directory,
    );
    if (mine.length === 0) return [`${name} has no Dependabot run recorded`];
    const newest = new Date(
      Math.max(...mine.map((run) => Date.parse(run.createdAt))),
    ).toISOString();
    const problems: string[] = [];
    if (now.getTime() - Date.parse(newest) > (days + GRACE_DAYS) * DAY_MS)
      problems.push(
        `${name} has not run since ${newest}, past its ${each.interval} interval plus two days`,
      );
    const since = now.getTime() - days * DAY_MS;
    for (const run of mine)
      if (
        Date.parse(run.createdAt) >= since &&
        run.conclusion !== null &&
        !PASSING.has(run.conclusion) &&
        !isFixed(run.title, fixed)
      )
        problems.push(
          `${name}: "${run.title}" ended ${run.conclusion}: ${run.url}`,
        );
    return problems;
  });
}

export interface RunDeps {
  readonly repo: string;
  readonly now: Date;
  readonly readConfig: () => string;
  readonly gh: (args: readonly string[]) => string;
  readonly plant: boolean;
  readonly report: (problems: readonly string[]) => string[];
}

/** Runs the check once (AC2, AC3): what it found and did, and whether it passed. */
export function runDependabotCheck(deps: RunDeps): {
  ok: boolean;
  lines: string[];
} {
  let problems: string[];
  try {
    const ecosystems = ecosystemsOf(deps.readConfig());
    // The longest window any ecosystem needs: its interval plus two days.
    const days = Math.max(
      ...ecosystems.map((each) => INTERVAL_DAYS[each.interval] ?? 0),
    );
    const since = new Date(deps.now.getTime() - (days + GRACE_DAYS) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const pages: unknown = JSON.parse(
      deps.gh([
        'api',
        '--paginate',
        '--slurp',
        `repos/${deps.repo}/actions/runs?event=dynamic&per_page=100&created=>=${since}`,
      ]),
    );
    const runs = (Array.isArray(pages) ? pages : [])
      .flatMap((page: unknown): unknown[] =>
        isRecord(page) && Array.isArray(page.workflow_runs)
          ? (page.workflow_runs as unknown[])
          : [],
      )
      .flatMap((run: unknown) => {
        const read = isRecord(run) ? runOf(run) : undefined;
        return read === undefined ? [] : [read];
      });
    const first = ecosystems[0];
    if (deps.plant && first !== undefined)
      runs.push({
        label: RUN_LABELS[first.ecosystem] ?? first.ecosystem,
        directory: first.directory,
        title: 'planted failure (#458 AC3)',
        url: 'https://github.com/shyden-labs/yawelo-idle/issues/458',
        conclusion: 'failure',
        createdAt: deps.now.toISOString(),
      });
    const fixed = fixedPackages(
      JSON.parse(
        deps.gh([
          'api',
          '--paginate',
          '--slurp',
          `repos/${deps.repo}/dependabot/alerts?per_page=100`,
        ]),
      ),
    );
    problems = judgeDependabot(ecosystems, runs, deps.now, { fixed });
  } catch (error) {
    problems = [
      `the check could not read Dependabot's runs: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
  if (problems.length === 0)
    return {
      ok: true,
      lines: ['✓ Dependabot ran every ecosystem within its interval'],
    };
  return {
    ok: false,
    lines: [
      ...problems.map((problem) => `✗ ${problem}`),
      ...deps.report(problems),
    ],
  };
}

/** The repository the check reads, from GITHUB_REPOSITORY. */
export function repoFrom(
  env: Readonly<Record<string, string | undefined>>,
): string {
  const repo = env['GITHUB_REPOSITORY'];
  if (repo === undefined || repo === '')
    throw new Error('GITHUB_REPOSITORY is not set');
  return repo;
}

/** The issue a Dependabot outage is reported on (AC3). */
export const dependabotOutage = (problems: readonly string[]): Outage => ({
  title: ISSUE_TITLE,
  lead: 'The daily Dependabot check (dependabot-daily.yml, #458) found:',
  problems,
  footer:
    "Open the repository's Dependabot tab or the run named above, fix " +
    'the cause, and add this issue to the board. Until then no ' +
    'dependency update, security fixes included, reaches a pull request.',
});

if (import.meta.main) {
  const repo = repoFrom(process.env);
  const { ok, lines } = runDependabotCheck({
    repo,
    now: new Date(),
    readConfig: () => readFileSync('.github/dependabot.yml', 'utf8'),
    gh: runGh,
    plant: process.env['PLANT_FAILURE'] === 'true',
    report: (problems) => report(repo, runGh, dependabotOutage(problems)),
  });
  for (const line of lines) (ok ? console.log : console.error)(line);
  if (!ok) process.exit(1);
}
