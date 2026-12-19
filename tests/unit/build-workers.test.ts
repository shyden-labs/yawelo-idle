import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildWorkers, type Run } from '../../scripts/build-workers';
import {
  builtProject,
  CF_WORKERS,
  workerOutput,
} from '../support/worker-builds';

/**
 * The Workers `cf` builds for their suites (#1238), `vite build` stood in. Each
 * build is copied out of the project, since the next mode overwrites it.
 */
const FIXTURES = fileURLToPath(
  new URL('fixtures/worker-coverage/', import.meta.url),
);

/** A repo-like folder, and a `vite build` that writes `files` as its bundle. */
function world(files: readonly string[] = ['index.js', 'index.js.map']) {
  const repo = mkdtempSync(join(tmpdir(), 'build-workers-'));
  const runs: { cwd: string; args: readonly string[] }[] = [];
  const run: Run = (args, cwd) => {
    runs.push({ cwd, args });
    const worker = workerOutput(cwd);
    mkdirSync(join(worker, 'bundle'), { recursive: true });
    writeFileSync(
      join(worker, 'worker.config.json'),
      JSON.stringify({ name: `built-${String(args.at(-1))}` }),
    );
    for (const file of files)
      copyFileSync(
        join(FIXTURES, file.endsWith('.map') ? 'bundle.js.map' : 'bundle.js'),
        join(worker, 'bundle', file),
      );
  };
  return { repo, runs, run, dir: join(repo, 'built') };
}

const nameOf = (project: string): unknown =>
  (
    JSON.parse(
      readFileSync(join(workerOutput(project), 'worker.config.json'), 'utf8'),
    ) as { name: unknown }
  ).name;
const bundleOf = (project: string): string =>
  readFileSync(join(workerOutput(project), 'bundle/index.js'), 'utf8');

describe('buildWorkers', () => {
  it('builds each Worker in its project and mode, and keeps every build', () => {
    const { repo, runs, run, dir } = world();

    buildWorkers({
      workers: ['apps/a@dev', 'apps/a@other'],
      dir,
      repo,
      run,
      covered: false,
    });

    expect(runs).toEqual([
      {
        cwd: join(repo, 'apps/a'),
        args: ['npx', '--no', 'vite', 'build', '--mode', 'dev'],
      },
      {
        cwd: join(repo, 'apps/a'),
        args: ['npx', '--no', 'vite', 'build', '--mode', 'other'],
      },
    ]);
    expect(nameOf(builtProject(dir, 'apps/a@dev'))).toBe('built-dev');
    expect(nameOf(builtProject(dir, 'apps/a@other'))).toBe('built-other');
  });

  it('serves the bundle as cf built it when coverage is not asked for', () => {
    const { repo, run, dir } = world();

    buildWorkers({ workers: ['apps/a@dev'], dir, repo, run, covered: false });

    expect(bundleOf(builtProject(dir, 'apps/a@dev'))).toBe(
      readFileSync(join(FIXTURES, 'bundle.js'), 'utf8'),
    );
  });

  it('counts the bundle under coverage, leaving the project’s own build as cf wrote it', () => {
    const { repo, run, dir } = world();

    buildWorkers({ workers: ['apps/a@dev'], dir, repo, run, covered: true });

    expect(bundleOf(builtProject(dir, 'apps/a@dev'))).toContain('coverage() {');
    expect(bundleOf(join(repo, 'apps/a'))).toBe(
      readFileSync(join(FIXTURES, 'bundle.js'), 'utf8'),
    );
  });

  it('names the counted bundle’s sources where they are, not from the copy’s folder', () => {
    const { repo, run, dir } = world();

    buildWorkers({ workers: ['apps/a@dev'], dir, repo, run, covered: true });

    expect(bundleOf(builtProject(dir, 'apps/a@dev'))).toContain(
      JSON.stringify(
        join(workerOutput(join(repo, 'apps/a')), 'bundle/fixture-worker.ts'),
      ),
    );
  });

  it('replaces an earlier build, so no file of it is served', () => {
    const { repo, run, dir } = world();
    const stale = join(builtProject(dir, 'apps/a@dev'), 'stale.js');
    mkdirSync(join(stale, '..'), { recursive: true });
    writeFileSync(stale, '');

    buildWorkers({ workers: ['apps/a@dev'], dir, repo, run, covered: false });

    expect(existsSync(stale)).toBe(false);
  });

  it.each([
    ['no map', ['index.js']],
    ['two mapped bundles', ['index.js', 'index.js.map', 'b.js', 'b.js.map']],
  ])('refuses to count a build with %s, naming the Worker', (_case, files) => {
    const { repo, run, dir } = world(files);

    expect(() => {
      buildWorkers({ workers: ['apps/a@dev'], dir, repo, run, covered: true });
    }).toThrow('expected one bundle with a source map from apps/a@dev');
  });

  it('refuses a Worker named without a mode', () => {
    const { repo, run, dir } = world();

    expect(() => {
      buildWorkers({ workers: ['apps/a'], dir, repo, run, covered: false });
    }).toThrow('apps/a names no mode: write <project>@<mode>');
  });

  it('builds every Worker the suites start through cf', () => {
    expect(CF_WORKERS).toEqual([
      'apps/door@prod',
      'apps/site@dev',
      'apps/site@roadmap-test',
      'apps/sync-worker@dev',
      'apps/sync-worker@injected',
      'apps/web@dev',
    ]);
  });
});
