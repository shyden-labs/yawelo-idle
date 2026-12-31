import { join } from 'node:path';

/**
 * The builds the Worker suites serve (#1238), made by
 * `scripts/build-workers.ts`. A Worker is named `<project>@<mode>`, the folder
 * holding its cloudflare.config.ts and the mode `cf build` runs it in. Each
 * build is kept apart, since a project's own output holds its last mode only.
 */

/** Every Worker the suites start from a `cf` build. */
export const CF_WORKERS: readonly string[] = [
  'apps/door@prod',
  'apps/site@dev',
  // apps/site@roadmap-test is not here: the roadmap tests run it under
  // Cloudflare's Vitest plugin, which builds it, outside the coverage figure
  // (#1476, Shyden 2026-12-29).
  'apps/sync-worker@dev',
  'apps/sync-worker@injected',
  'apps/web@dev',
];

/** A Worker's name as one folder name, its slashes as `__`. */
export const workerKey = (worker: string): string =>
  worker.replaceAll('/', '__');

/** The folder under `dir` a Worker is served from, laid out as a project's. */
export const builtProject = (dir: string, worker: string): string =>
  join(dir, workerKey(worker));

/** The one Worker in a project's Build Output. */
export const workerOutput = (project: string): string =>
  join(project, '.cloudflare/output/v1/workers/default');

/**
 * Where the builds and the counts go: under WORKER_COVERAGE_DIR when coverage
 * is measured, else a cache folder with no counts.
 */
export function buildFolders(
  repo: string,
  coverageDir: string | undefined,
): { dir: string; raw: string | undefined } {
  return coverageDir === undefined
    ? {
        dir: join(repo, 'node_modules/.cache/yawelo-idle/workers'),
        raw: undefined,
      }
    : { dir: join(coverageDir, 'cf-build'), raw: join(coverageDir, 'raw') };
}
