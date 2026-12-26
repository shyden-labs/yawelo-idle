import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  dependabotOutage,
  ecosystemsOf,
  fixedPackages,
  judgeDependabot,
  repoFrom,
  runDependabotCheck,
  runOf,
  type DependabotRun,
  type Ecosystem,
} from '../../scripts/dependabot-check';

/**
 * The daily Dependabot check (#458): every ecosystem in .github/dependabot.yml
 * must have run within its interval plus two days, and every run in the last
 * interval must have ended `success` or `skipped`. AC0 (measured 2026-11-10,
 * on the issue): a scan with nothing to update leaves a run of its own,
 * named with Dependabot's internal ecosystem name.
 */

const NOW = new Date('2026-11-11T01:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const ago = (ms: number): string => new Date(NOW.getTime() - ms).toISOString();

const NPM: Ecosystem = { ecosystem: 'npm', directory: '/', interval: 'weekly' };
const ACTIONS: Ecosystem = {
  ecosystem: 'github-actions',
  directory: '/',
  interval: 'weekly',
};

const run = (overrides: Partial<DependabotRun>): DependabotRun => ({
  label: 'npm_and_yarn',
  directory: '/',
  title: 'npm_and_yarn in /. - Update #1',
  url: 'https://github.com/shyden-labs/yawelo-idle/actions/runs/1',
  conclusion: 'success',
  createdAt: ago(DAY_MS),
  ...overrides,
});

describe('ecosystemsOf', () => {
  it("reads this repository's config: every ecosystem with its directory and interval", () => {
    expect(
      ecosystemsOf(readFileSync('.github/dependabot.yml', 'utf8')),
    ).toEqual(expect.arrayContaining([NPM, ACTIONS]));
  });

  it('requires an ecosystem added to the config, with no code change', () => {
    const config = `version: 2
updates:
  - package-ecosystem: 'npm'
    directory: '/'
    schedule: { interval: 'weekly' }
  - package-ecosystem: 'docker'
    directory: '/docker/node'
    schedule: { interval: 'daily' }
`;
    expect(ecosystemsOf(config)).toEqual([
      NPM,
      { ecosystem: 'docker', directory: '/docker/node', interval: 'daily' },
    ]);
  });

  it('fails by name on a config it cannot parse', () => {
    expect(() => ecosystemsOf('updates: [')).toThrow(
      '.github/dependabot.yml cannot be parsed',
    );
  });

  it('fails by name on an update with no schedule interval', () => {
    expect(() =>
      ecosystemsOf(
        "version: 2\nupdates:\n  - package-ecosystem: 'npm'\n    directory: '/'\n",
      ),
    ).toThrow(
      '.github/dependabot.yml: update 1 has no package-ecosystem, directory or schedule.interval',
    );
  });
});

describe('runOf: a Dependabot run, read from its title', () => {
  const api = (name: string) => ({
    name,
    path: 'dynamic/dependabot/dependabot-updates',
    html_url: 'https://github.com/x/y/actions/runs/9',
    conclusion: 'success',
    created_at: '2026-11-07T08:03:37Z',
  });

  it("reads a weekly scan's ecosystem and directory (/. is /)", () => {
    expect(runOf(api('npm_and_yarn in /. - Update #1686521844'))).toEqual({
      label: 'npm_and_yarn',
      directory: '/',
      title: 'npm_and_yarn in /. - Update #1686521844',
      url: 'https://github.com/x/y/actions/runs/9',
      conclusion: 'success',
      createdAt: '2026-11-07T08:03:37Z',
    });
  });

  it("reads a dependency update's ecosystem and directory", () => {
    expect(
      runOf(
        api(
          'github_actions in / for actions/upload-artifact - Update #1685690235',
        ),
      ),
    ).toMatchObject({ label: 'github_actions', directory: '/' });
  });

  it('reads a subdirectory', () => {
    expect(
      runOf(api('docker in /docker/node - Update #1686521848')),
    ).toMatchObject({
      label: 'docker',
      directory: '/docker/node',
    });
  });

  it('skips a dynamic run that is not a Dependabot update', () => {
    expect(
      runOf({ ...api('CodeQL'), path: 'dynamic/github-code-scanning/codeql' }),
    ).toBeUndefined();
  });

  it('reads a run still going as no conclusion', () => {
    expect(
      runOf({ ...api('npm_and_yarn in /. - Update #1'), conclusion: null }),
    ).toMatchObject({ conclusion: null });
  });
});

describe('judgeDependabot', () => {
  it('passes when every ecosystem ran successfully within its interval', () => {
    expect(
      judgeDependabot(
        [NPM, ACTIONS],
        [
          run({}),
          run({
            label: 'github_actions',
            title: 'github_actions in /. - Update #2',
          }),
        ],
        NOW,
      ),
    ).toEqual([]);
  });

  it('passes a weekly ecosystem whose newest run is exactly 9 days old', () => {
    expect(
      judgeDependabot([NPM], [run({ createdAt: ago(9 * DAY_MS) })], NOW),
    ).toEqual([]);
  });

  it('fails a weekly ecosystem whose newest run is one second past 9 days', () => {
    expect(
      judgeDependabot([NPM], [run({ createdAt: ago(9 * DAY_MS + 1000) })], NOW),
    ).toEqual([
      `npm in / has not run since ${ago(9 * DAY_MS + 1000)}, past its weekly interval plus two days`,
    ]);
  });

  it('fails a daily ecosystem silent for one second past 3 days', () => {
    const daily: Ecosystem = { ...NPM, interval: 'daily' };
    expect(
      judgeDependabot(
        [daily],
        [run({ createdAt: ago(3 * DAY_MS + 1000) })],
        NOW,
      ),
    ).toHaveLength(1);
  });

  it('fails an ecosystem with no run ever recorded', () => {
    expect(judgeDependabot([ACTIONS], [run({})], NOW)).toEqual([
      'github-actions in / has no Dependabot run recorded',
    ]);
  });

  it("does not count another directory's runs", () => {
    const docker: Ecosystem = {
      ecosystem: 'docker',
      directory: '/docker/node',
      interval: 'weekly',
    };
    expect(
      judgeDependabot(
        [docker],
        [run({ label: 'docker', directory: '/.github/node' })],
        NOW,
      ),
    ).toEqual(['docker in /docker/node has no Dependabot run recorded']);
  });

  it('fails a failed run in the last interval, naming its title and address', () => {
    const failed = run({
      conclusion: 'failure',
      title: 'npm_and_yarn in /. for minimatch - Update #1681611166',
      url: 'https://github.com/x/y/actions/runs/7',
      createdAt: ago(2 * DAY_MS),
    });
    expect(judgeDependabot([NPM], [run({}), failed], NOW)).toEqual([
      'npm in /: "npm_and_yarn in /. for minimatch - Update #1681611166" ended failure: https://github.com/x/y/actions/runs/7',
    ]);
  });

  describe('a failed security update whose advisory is fixed (#1321)', () => {
    const failed = (packages: string): DependabotRun =>
      run({
        conclusion: 'failure',
        title: `npm_and_yarn in /. for ${packages} - Update #1819553874`,
        url: 'https://github.com/x/y/actions/runs/9',
        createdAt: ago(2 * DAY_MS),
      });
    const line = (packages: string): string =>
      `npm in /: "npm_and_yarn in /. for ${packages} - Update #1819553874" ended failure: https://github.com/x/y/actions/runs/9`;

    it('is not reported when its one package has only fixed alerts', () => {
      expect(
        judgeDependabot([NPM], [run({}), failed('domutils')], NOW, {
          fixed: new Set(['domutils']),
        }),
      ).toEqual([]);
    });

    it('is not reported when every package it names has only fixed alerts', () => {
      expect(
        judgeDependabot(
          [NPM],
          [run({}), failed('@vitest/coverage-v8, vitest')],
          NOW,
          { fixed: new Set(['@vitest/coverage-v8', 'vitest']) },
        ),
      ).toEqual([]);
    });

    it('is reported when one package it names is not among the fixed', () => {
      expect(
        judgeDependabot(
          [NPM],
          [run({}), failed('@vitest/coverage-v8, vitest')],
          NOW,
          { fixed: new Set(['vitest']) },
        ),
      ).toEqual([line('@vitest/coverage-v8, vitest')]);
    });

    it('is reported when no fixed packages are known', () => {
      expect(
        judgeDependabot([NPM], [run({}), failed('domutils')], NOW),
      ).toEqual([line('domutils')]);
    });

    it('is reported when its title names no package', () => {
      const unnamed = run({
        conclusion: 'failure',
        title: 'npm_and_yarn in /. - Update #1751296100',
        url: 'https://github.com/x/y/actions/runs/9',
      });
      expect(
        judgeDependabot([NPM], [run({}), unnamed], NOW, {
          fixed: new Set(['npm_and_yarn', '/.', '']),
        }),
      ).toEqual([
        'npm in /: "npm_and_yarn in /. - Update #1751296100" ended failure: https://github.com/x/y/actions/runs/9',
      ]);
    });
  });

  describe('fixedPackages: the packages whose every Dependabot alert is closed (#1321)', () => {
    const alert = (name: string, state: string) => ({
      state,
      dependency: { package: { ecosystem: 'npm', name } },
    });

    it.each(['fixed', 'dismissed', 'auto_dismissed'])(
      'counts a package whose one alert is %s',
      (state) => {
        expect([...fixedPackages([[alert('domutils', state)]])]).toEqual([
          'domutils',
        ]);
      },
    );

    it('leaves out a package with any open alert', () => {
      expect([
        ...fixedPackages([
          [alert('minimatch', 'fixed')],
          [alert('minimatch', 'open'), alert('domutils', 'fixed')],
        ]),
      ]).toEqual(['domutils']);
    });

    it('reads every page', () => {
      expect([
        ...fixedPackages([[alert('a', 'fixed')], [alert('b', 'fixed')]]),
      ]).toEqual(['a', 'b']);
    });

    it('fails by name on an answer that is not a list of pages', () => {
      expect(() => fixedPackages({ message: 'Not Found' })).toThrow(
        "Dependabot's alerts cannot be read: not a list of pages",
      );
    });

    it('fails by name on an alert with no package name or state', () => {
      expect(() => fixedPackages([[{ state: 'fixed' }]])).toThrow(
        "Dependabot's alerts cannot be read: an alert has no package name or state",
      );
    });
  });

  it('accepts a skipped run', () => {
    expect(
      judgeDependabot([NPM], [run({ conclusion: 'skipped' })], NOW),
    ).toEqual([]);
  });

  it('ignores a failure older than the last interval', () => {
    expect(
      judgeDependabot(
        [NPM],
        [run({}), run({ conclusion: 'failure', createdAt: ago(8 * DAY_MS) })],
        NOW,
      ),
    ).toEqual([]);
  });

  it('ignores a run still going', () => {
    expect(
      judgeDependabot([NPM], [run({}), run({ conclusion: null })], NOW),
    ).toEqual([]);
  });

  it('fails an ecosystem whose run name is unknown, naming it', () => {
    const pip: Ecosystem = {
      ecosystem: 'pip',
      directory: '/',
      interval: 'weekly',
    };
    expect(judgeDependabot([pip], [], NOW)).toEqual([
      'pip in /: no known Dependabot run name for this ecosystem; add it to RUN_LABELS in scripts/dependabot-check.ts',
    ]);
  });

  it('fails an interval it cannot measure, naming it', () => {
    const quarterly: Ecosystem = { ...NPM, interval: 'quarterly' };
    expect(judgeDependabot([quarterly], [run({})], NOW)).toEqual([
      'npm in /: interval quarterly is not daily, weekly or monthly',
    ]);
  });
});

describe('runDependabotCheck: the whole daily run', () => {
  const CONFIG = `version: 2
updates:
  - package-ecosystem: 'npm'
    directory: '/'
    schedule: { interval: 'weekly' }
`;
  const page = (runs: Record<string, unknown>[]) =>
    JSON.stringify([{ workflow_runs: runs }]);
  const apiRun = (overrides: Record<string, unknown>) => ({
    name: 'npm_and_yarn in /. - Update #1',
    path: 'dynamic/dependabot/dependabot-updates',
    html_url: 'https://github.com/x/y/actions/runs/1',
    conclusion: 'success',
    created_at: ago(DAY_MS),
    ...overrides,
  });
  const deps = (
    answer: string,
    reported: string[][],
    overrides: Partial<Parameters<typeof runDependabotCheck>[0]> = {},
  ): Parameters<typeof runDependabotCheck>[0] => ({
    repo: 'shyden-labs/yawelo-idle',
    now: NOW,
    readConfig: () => CONFIG,
    gh: (args) =>
      args.some((a) => a.includes('/dependabot/alerts')) ? '[[]]' : answer,
    plant: false,
    report: (problems) => {
      reported.push([...problems]);
      return ['opened #1'];
    },
    ...overrides,
  });

  it('asks for the dynamic runs since the longest window began', () => {
    const asked: string[][] = [];
    runDependabotCheck(
      deps(page([apiRun({})]), [], {
        gh: (args) => {
          asked.push([...args]);
          return page([apiRun({})]);
        },
      }),
    );
    expect(asked).toEqual([
      [
        'api',
        '--paginate',
        '--slurp',
        'repos/shyden-labs/yawelo-idle/actions/runs?event=dynamic&per_page=100&created=>=2026-11-02',
      ],
      [
        'api',
        '--paginate',
        '--slurp',
        'repos/shyden-labs/yawelo-idle/dependabot/alerts?per_page=100',
      ],
    ]);
  });

  it('passes, reporting nothing, when the ecosystem ran', () => {
    const reported: string[][] = [];
    expect(runDependabotCheck(deps(page([apiRun({})]), reported))).toEqual({
      ok: true,
      lines: ['✓ Dependabot ran every ecosystem within its interval'],
    });
    expect(reported).toEqual([]);
  });

  it('reports a failed run and fails', () => {
    const reported: string[][] = [];
    const result = runDependabotCheck(
      deps(page([apiRun({}), apiRun({ conclusion: 'failure' })]), reported),
    );
    expect(result.ok).toBe(false);
    expect(reported).toHaveLength(1);
    expect(result.lines).toContain('opened #1');
  });

  it('does not report a failed update whose advisory is fixed (#1321)', () => {
    const reported: string[][] = [];
    const failed = apiRun({
      name: 'npm_and_yarn in /. for domutils - Update #1819553874',
      conclusion: 'failure',
    });
    const alerts = JSON.stringify([
      [{ state: 'fixed', dependency: { package: { name: 'domutils' } } }],
    ]);
    const result = runDependabotCheck(
      deps(page([apiRun({}), failed]), reported, {
        gh: (args) =>
          args.some((a) => a.includes('/dependabot/alerts'))
            ? alerts
            : page([apiRun({}), failed]),
      }),
    );
    expect(result).toEqual({
      ok: true,
      lines: ['✓ Dependabot ran every ecosystem within its interval'],
    });
    expect(reported).toEqual([]);
  });

  it('reports alerts it cannot read and fails (#1321)', () => {
    const reported: string[][] = [];
    const result = runDependabotCheck(
      deps(page([apiRun({})]), reported, {
        gh: (args) =>
          args.some((a) => a.includes('/dependabot/alerts'))
            ? '{"message":"Resource not accessible by integration"}'
            : page([apiRun({})]),
      }),
    );
    expect(result.ok).toBe(false);
    expect(reported).toEqual([
      [
        "the check could not read Dependabot's runs: Dependabot's alerts cannot be read: not a list of pages",
      ],
    ]);
  });

  it('reports the planted failure when asked', () => {
    const reported: string[][] = [];
    runDependabotCheck(deps(page([apiRun({})]), reported, { plant: true }));
    expect(reported).toEqual([
      [
        'npm in /: "planted failure (#458 AC3)" ended failure: https://github.com/shyden-labs/yawelo-idle/issues/458',
      ],
    ]);
  });

  it('reports a config it cannot read and fails', () => {
    const reported: string[][] = [];
    const result = runDependabotCheck(
      deps('[]', reported, { readConfig: () => 'updates: [' }),
    );
    expect(result.ok).toBe(false);
    expect(reported[0]?.[0]).toMatch(
      /^the check could not read Dependabot's runs: \.github\/dependabot\.yml cannot be parsed/,
    );
  });

  it('reports an answer from GitHub it cannot read and fails', () => {
    const reported: string[][] = [];
    const result = runDependabotCheck(deps('not json', reported));
    expect(result.ok).toBe(false);
    expect(reported[0]?.[0]).toMatch(
      /^the check could not read Dependabot's runs: /,
    );
  });
});

describe('the command line', () => {
  it('fails by name on a config with no updates list', () => {
    expect(() => ecosystemsOf('version: 2\n')).toThrow(
      '.github/dependabot.yml cannot be parsed: no updates list',
    );
  });

  it('reads the repository from GITHUB_REPOSITORY', () => {
    expect(repoFrom({ GITHUB_REPOSITORY: 'shyden-labs/yawelo-idle' })).toBe(
      'shyden-labs/yawelo-idle',
    );
  });

  it('refuses a missing GITHUB_REPOSITORY, naming it', () => {
    expect(() => repoFrom({})).toThrow('GITHUB_REPOSITORY is not set');
  });

  it('reports on one issue, naming the check', () => {
    expect(dependabotOutage(['npm in / stopped'])).toMatchObject({
      title: 'Dependabot has stopped updating',
      lead: 'The daily Dependabot check (dependabot-daily.yml, #458) found:',
      problems: ['npm in / stopped'],
    });
  });
});
