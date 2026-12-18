/**
 * The production site Worker's bundle, checked before any production deploy
 * (#425 AC9): `wrangler deploy --dry-run` against `apps/site/prod/wrangler.jsonc`
 * must finish building, bind the Roadmap Durable Object, and name no dev
 * resource in its bindings or its bundle. Run in CI's browsers job after the
 * production site is built (`npm run check:prod-bundle`).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Every dev resource name the dev site config and the dev hosts use. */
export const DEV_MARKERS: readonly string[] = [
  'yawelo-idle-site-dev',
  'yawelo-idle-web-dev',
  'dev.yaweloidle.com',
  'dev-api.yaweloidle.com',
  'workers.dev',
  'DOOR_REQUIRED',
];

const FINISHED = '--dry-run: exiting now.';
const ROADMAP_BINDING = /^env\.ROADMAP \(Roadmap\)\s+Durable Object\s*$/m;

/** What is wrong with a dry-run's output and the bundle it wrote; empty when nothing. */
export function prodBundleProblems(
  output: string,
  bundle: string | undefined,
): string[] {
  const problems: string[] = [];
  if (!output.includes(FINISHED))
    problems.push(`the dry-run did not finish: no "${FINISHED}" line`);
  if (!ROADMAP_BINDING.test(output))
    problems.push('no Durable Object binding env.ROADMAP (Roadmap)');
  if (bundle === undefined) problems.push('no bundle was written');
  for (const marker of DEV_MARKERS) {
    if (output.includes(marker))
      problems.push(`the dry-run output names a dev resource: ${marker}`);
    if (bundle?.includes(marker))
      problems.push(`the bundle names a dev resource: ${marker}`);
  }
  return problems;
}

if (import.meta.main) {
  const outdir = mkdtempSync(join(tmpdir(), 'prod-bundle-'));
  const run = spawnSync(
    'npx',
    [
      '--no',
      'wrangler',
      'deploy',
      '--dry-run',
      '--config',
      'apps/site/prod/wrangler.jsonc',
      '--outdir',
      outdir,
    ],
    { encoding: 'utf8' },
  );
  const output = `${run.stdout}\n${run.stderr}`;
  console.log(output);
  const bundleFile = join(outdir, 'prod.js');
  const bundle = existsSync(bundleFile)
    ? readFileSync(bundleFile, 'utf8')
    : undefined;
  rmSync(outdir, { recursive: true, force: true });
  const problems = prodBundleProblems(output, bundle);
  if (run.status !== 0)
    problems.unshift(`wrangler exited ${String(run.status)}`);
  for (const problem of problems) console.error(`::error::${problem}`);
  if (problems.length === 0)
    console.log(
      'The production bundle builds, binds Roadmap and names no dev resource.',
    );
  process.exitCode = problems.length > 0 ? 1 : 0;
}
