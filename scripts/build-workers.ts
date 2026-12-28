/**
 * Builds the Workers the Worker suites serve (#1238), each in its mode with
 * the Vite build `cf build` runs (`cf build` itself would build only Astro's
 * pages in apps/site), and keeps each build in its own folder
 * (tests/support/worker-builds.ts).
 * With WORKER_COVERAGE_DIR set, each bundle is counted as it runs (#1093).
 *
 *   node scripts/build-workers.ts
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildFolders,
  builtProject,
  CF_WORKERS,
  workerOutput,
} from '../tests/support/worker-builds.ts';
import { instrumentWorker } from './worker-coverage.ts';

/** Runs a command in a folder; a failure throws. */
export type Run = (args: readonly string[], cwd: string) => void;

export interface BuildDeps {
  /** Each Worker, as `<project>@<mode>`. */
  readonly workers: readonly string[];
  /** Where the builds are kept. */
  readonly dir: string;
  readonly repo: string;
  readonly run: Run;
  /** Whether each bundle counts what runs. */
  readonly covered: boolean;
}

/**
 * Rewrites a build's one bundle to count what runs, mapped to its sources.
 * The map names them from `source`, the project the build was copied from, so
 * each is made a full path: read from the copy's folder, they would be files
 * outside the repo, which the report leaves out.
 */
function count(project: string, worker: string, source: string): void {
  const bundles = join(workerOutput(project), 'bundle');
  const files = readdirSync(bundles);
  const mapped = files.filter((file) => files.includes(`${file}.map`));
  const [bundle] = mapped;
  if (mapped.length !== 1 || bundle === undefined)
    throw new Error(
      `expected one bundle with a source map from ${worker}, found ${String(mapped.length)}`,
    );
  const path = join(bundles, bundle);
  const map = JSON.parse(readFileSync(`${path}.map`, 'utf8')) as {
    sources: string[];
  };
  const from = join(workerOutput(source), 'bundle');
  writeFileSync(
    path,
    instrumentWorker(
      readFileSync(path, 'utf8'),
      { ...map, sources: map.sources.map((file) => resolve(from, file)) },
      path,
    ),
  );
}

export function buildWorkers({
  workers,
  dir,
  repo,
  run,
  covered,
}: BuildDeps): void {
  for (const worker of workers) {
    const [project, mode] = worker.split('@');
    if (project === undefined || mode === undefined)
      throw new Error(`${worker} names no mode: write <project>@<mode>`);
    const source = join(repo, project);
    run(['npx', '--no', 'vite', 'build', '--mode', mode], source);
    const built = builtProject(dir, worker);
    rmSync(built, { recursive: true, force: true });
    cpSync(
      join(source, '.cloudflare/output'),
      join(built, '.cloudflare/output'),
      {
        recursive: true,
      },
    );
    if (covered) count(built, worker, source);
  }
}

if (import.meta.main) {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const coverage = process.env.WORKER_COVERAGE_DIR;
  const { dir, raw } = buildFolders(
    repo,
    coverage === undefined ? undefined : resolve(coverage),
  );
  buildWorkers({
    workers: CF_WORKERS,
    dir,
    repo,
    covered: raw !== undefined,
    run: ([command, ...args], cwd) => {
      if (command === undefined) throw new Error('no command');
      execFileSync(command, args, { cwd, stdio: 'inherit' });
    },
  });
}
