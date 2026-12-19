import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { main as report } from '../../scripts/worker-coverage-report.ts';
import { CF_WORKERS, workerKey } from '../support/worker-builds.ts';

/**
 * #1093: the step after the Worker suites, which turns the counts they saved
 * into one lcov per Worker. tests/unit/build-workers.test.ts holds the counted
 * builds made before them.
 */

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIXTURES = join(REPO, 'tests/unit/fixtures/worker-coverage');

/** A Worker, and the folder its counts are saved under. */
function world() {
  const root = mkdtempSync(join(tmpdir(), 'worker-coverage-cli-'));
  return { root, worker: 'apps/fixture@dev', dir: join(root, '.workers') };
}

describe('worker-coverage-report', () => {
  it('has Sonar read the report of every Worker a suite counts (#1238)', () => {
    const read = /^sonar\.javascript\.lcov\.reportPaths=(.*)$/m
      .exec(readFileSync(join(REPO, 'sonar-project.properties'), 'utf8'))?.[1]
      ?.split(',')
      .filter((path) => path.startsWith('coverage/worker-'));
    expect(read?.sort()).toEqual(
      CF_WORKERS.map(
        (worker) => `coverage/worker-${workerKey(worker)}/lcov.info`,
      ).sort(),
    );
  });

  it('writes one lcov per Worker from the counts its suites saved', async () => {
    const { root, worker, dir } = world();
    const key = workerKey(worker);
    // Counts as the instrumented Worker reports them. The fixture's map names
    // its source beside the bundle, so the counts name the fixture's path.
    const counts = await countsFor(join(FIXTURES, 'bundle.js'));
    mkdirSync(join(dir, 'raw', key), { recursive: true });
    writeFileSync(join(dir, 'raw', key, 'one.json'), counts);

    await report({
      workers: [worker],
      dir,
      repo: REPO,
      out: join(root, 'coverage'),
    });

    const lcov = readFileSync(
      join(root, 'coverage', `worker-${key}`, 'lcov.info'),
      'utf8',
    );
    expect(lcov).toContain(
      'SF:tests/unit/fixtures/worker-coverage/fixture-worker.ts\n',
    );
  });

  it("writes each Worker's counts as a coverage map too, named from the repo root, for the overall gate (#1103)", async () => {
    const { root, worker, dir } = world();
    const key = workerKey(worker);
    const counts = await countsFor(join(FIXTURES, 'bundle.js'));
    mkdirSync(join(dir, 'raw', key), { recursive: true });
    writeFileSync(join(dir, 'raw', key, 'one.json'), counts);

    await report({
      workers: [worker],
      dir,
      repo: REPO,
      out: join(root, 'coverage'),
    });

    const map = JSON.parse(
      readFileSync(
        join(root, 'coverage', `worker-${key}`, 'coverage-final.json'),
        'utf8',
      ),
    ) as Record<string, { path: string; s: Record<string, number> }>;
    const file = 'tests/unit/fixtures/worker-coverage/fixture-worker.ts';
    expect(Object.keys(map)).toEqual([file]);
    expect(map[file]?.path).toBe(file);
    expect(Object.values(map[file]?.s ?? {}).length).toBeGreaterThan(0);
  });

  it('refuses a Worker whose counts name no file of the repo, naming it', async () => {
    const { root, worker, dir } = world();
    const key = workerKey(worker);
    mkdirSync(join(dir, 'raw', key), { recursive: true });
    writeFileSync(
      join(dir, 'raw', key, 'one.json'),
      await countsFor(join(FIXTURES, 'bundle.js')),
    );

    await expect(
      report({
        workers: [worker],
        dir,
        // The fixture's sources are outside this folder.
        repo: root,
        out: join(root, 'coverage'),
      }),
    ).rejects.toThrow(`the counts for ${worker} name no file of this repo`);
  });

  it('refuses a Worker whose suites saved no counts, naming it', async () => {
    const { root, worker, dir } = world();

    await expect(
      report({
        workers: [worker],
        dir,
        repo: root,
        out: join(root, 'coverage'),
      }),
    ).rejects.toThrow(
      `no counts for ${worker}: did its Worker suite run under coverage?`,
    );
  });
});

/** The counts of one /a request through the instrumented fixture bundle. */
async function countsFor(bundlePath: string): Promise<string> {
  const { instrumentWorker } = await import('../../scripts/worker-coverage.ts');
  const code = readFileSync(join(FIXTURES, 'bundle.js'), 'utf8');
  const map = JSON.parse(
    readFileSync(join(FIXTURES, 'bundle.js.map'), 'utf8'),
  ) as object;
  const runnable = instrumentWorker(code, map, bundlePath).replace(
    "import { WorkerEntrypoint as __yaweloEntrypoint } from 'cloudflare:workers';",
    'class __yaweloEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
  );
  const loaded = (await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(runnable).toString('base64')}`
  )) as {
    default: new (
      ctx: unknown,
      env: unknown,
    ) => {
      fetch(request: Request): Response;
      coverage(): string;
    };
  };
  const worker = new loaded.default({}, {});
  worker.fetch(new Request('https://x/a'));
  const all = JSON.parse(worker.coverage()) as Record<string, unknown>;
  return JSON.stringify({ [bundlePath]: all[bundlePath] });
}
