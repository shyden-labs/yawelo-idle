import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Miniflare, MiniflareOptions } from 'miniflare';
import { describe, expect, it } from 'vitest';
import { startBuiltWorker } from '../support/built-worker';
import { builtProject, workerOutput } from '../support/worker-builds';

/**
 * The door suite's Worker (#784, #1238): its `cf` build in miniflare, its
 * outgoing requests answered by the test, and its counts saved under coverage
 * (#1093 AC2). Miniflare is stood in here.
 */
const WORKER = 'apps/door@prod';
const CONFIG = {
  name: 'the-door',
  compatibilityDate: '2026-10-20',
  env: { KEPT: { type: 'text', value: 'kept' }, SECRET: { type: 'secret' } },
};

function built(): string {
  const dir = mkdtempSync(join(tmpdir(), 'built-worker-'));
  const output = workerOutput(builtProject(dir, WORKER));
  mkdirSync(join(output, 'bundle'), { recursive: true });
  writeFileSync(
    join(output, 'worker.config.json'),
    JSON.stringify({
      ...CONFIG,
      manifest: { type: 'partial', mainModule: 'index.js', modules: {} },
    }),
  );
  writeFileSync(join(output, 'bundle/index.js'), 'export default {};');
  writeFileSync(join(output, 'bundle/index.js.map'), '{}');
  return dir;
}

function fakeMiniflare() {
  const calls: string[] = [];
  const given: MiniflareOptions[] = [];
  const create = (options: MiniflareOptions): Miniflare => {
    given.push(options);
    return {
      ready: Promise.resolve(new URL('http://127.0.0.1:1')),
      getWorker: (name: string) =>
        Promise.resolve({
          coverage: () => {
            calls.push(`coverage ${name}`);
            return Promise.resolve('{"counted":1}');
          },
        }),
      dispose: () => {
        calls.push('dispose');
        return Promise.resolve();
      },
    } as unknown as Miniflare;
  };
  return { calls, given, create };
}

const outbound = () => Promise.reject(new Error('nothing is sent here'));
const onLog = (): void => undefined;
const start = (
  create: (options: MiniflareOptions) => Miniflare,
  dir: string,
  raw?: string,
) =>
  startBuiltWorker(
    {
      worker: WORKER,
      env: { SECRET: { type: 'text', value: 's' } },
      outbound,
      onLog,
    },
    { create, dir, raw },
  );

describe('startBuiltWorker', () => {
  it('runs the build with its own settings, the test’s values and the test’s outgoing side', async () => {
    const { given, create } = fakeMiniflare();

    await start(create, built());

    expect(given).toEqual([
      {
        handleStructuredLogs: onLog,
        workers: [
          {
            config: {
              ...CONFIG,
              env: { ...CONFIG.env, SECRET: { type: 'text', value: 's' } },
              manifest: {
                mainModule: 'index.js',
                modules: {
                  'index.js': { type: 'esm', contents: 'export default {};' },
                },
              },
            },
            dev: { outboundService: { type: 'fetcher', handler: outbound } },
          },
        ],
      },
    ]);
  });

  it('saves no counts when coverage is off', async () => {
    const { calls, create } = fakeMiniflare();

    await (await start(create, built())).dispose();

    expect(calls).toEqual(['dispose']);
  });

  it('saves the Worker’s counts before it stops, under coverage', async () => {
    const { calls, create } = fakeMiniflare();
    const dir = built();
    const raw = join(dir, 'raw');

    await (await start(create, dir, raw)).dispose();

    expect(calls).toEqual(['coverage the-door', 'dispose']);
    const folder = join(raw, 'apps__door@prod');
    const files = readdirSync(folder);
    expect(files).toHaveLength(1);
    expect(readFileSync(join(folder, String(files[0])), 'utf8')).toBe(
      '{"counted":1}',
    );
  });

  it('refuses a Worker that is not built, naming the command', async () => {
    const { create } = fakeMiniflare();
    const empty = mkdtempSync(join(tmpdir(), 'built-worker-'));

    await expect(start(create, empty)).rejects.toThrow(
      'apps/door@prod is not built: run node scripts/build-workers.ts',
    );
  });
});
