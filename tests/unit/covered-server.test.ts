import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coveredServer, type ServerFactory } from '../support/covered-server';
import { builtProject, workerOutput } from '../support/worker-builds';

/**
 * The Worker suites' test server (#1238): each Worker named as
 * `<project>@<mode>` is served from its build, and under coverage its counts
 * are saved when the server closes or resets.
 */
type Call = { method: string; options?: unknown };

function fakeServer(coverage: Record<string, string> = {}) {
  const calls: Call[] = [];
  const create = ((options: unknown) => {
    calls.push({ method: 'create', options });
    const step = (method: string) => () => {
      calls.push({ method });
      return Promise.resolve();
    };
    return {
      fetch: () => Promise.resolve('fetched'),
      getWorker: (name: string) => ({
        getExport: () =>
          Promise.resolve({
            coverage: () => {
              calls.push({ method: `coverage ${name}` });
              return Promise.resolve(coverage[name]);
            },
          }),
      }),
      close: step('close'),
      reset: step('reset'),
    };
  }) as unknown as ServerFactory;
  return { calls, create };
}

/** A folder of builds, each Worker's id to its deployed name. */
function builds(names: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'covered-server-'));
  for (const [id, name] of Object.entries(names)) {
    const output = workerOutput(builtProject(dir, id));
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, 'worker.config.json'), JSON.stringify({ name }));
  }
  return dir;
}

const ENV = { KEY: { type: 'text', value: 'k' } } as const;

describe('coveredServer', () => {
  it('serves each Worker from its build, with its test values', () => {
    const dir = builds({ 'apps/a@dev': 'a-dev', 'apps/b@dev': 'b-dev' });
    const { calls, create } = fakeServer();

    coveredServer(
      [{ worker: 'apps/a@dev', envOverrides: ENV }, { worker: 'apps/b@dev' }],
      { create, dir, raw: undefined },
    );

    expect(calls).toEqual([
      {
        method: 'create',
        options: {
          workers: [
            {
              projectDir: builtProject(dir, 'apps/a@dev'),
              envOverrides: ENV,
            },
            { projectDir: builtProject(dir, 'apps/b@dev') },
          ],
        },
      },
    ]);
  });

  it('refuses a Worker that was not built, naming it and the command', () => {
    const { create } = fakeServer();

    expect(() =>
      coveredServer([{ worker: 'apps/a@dev' }], {
        create,
        dir: builds({}),
        raw: undefined,
      }),
    ).toThrow('apps/a@dev is not built: run node scripts/build-workers.ts');
  });

  it('closes with nothing saved when coverage is not asked for', async () => {
    const dir = builds({ 'apps/a@dev': 'a-dev' });
    const { calls, create } = fakeServer();

    await coveredServer([{ worker: 'apps/a@dev' }], {
      create,
      dir,
      raw: undefined,
    }).close();

    expect(calls.map(({ method }) => method)).toEqual(['create', 'close']);
  });

  it.each(['close', 'reset'] as const)(
    'saves every Worker’s counts before a %s under coverage',
    async (method) => {
      const dir = builds({ 'apps/a@dev': 'a-dev', 'apps/b@dev': 'b-dev' });
      const raw = mkdtempSync(join(tmpdir(), 'covered-server-raw-'));
      const { calls, create } = fakeServer({
        'a-dev': '{"a":1}',
        'b-dev': '{}',
      });

      await coveredServer(
        [{ worker: 'apps/a@dev' }, { worker: 'apps/b@dev' }],
        { create, dir, raw },
      )[method]();

      expect(calls.map((call) => call.method)).toEqual([
        'create',
        'coverage a-dev',
        'coverage b-dev',
        method,
      ]);
      const saved = readdirSync(join(raw, 'apps__a@dev'));
      expect(saved).toHaveLength(1);
      expect(
        readFileSync(join(raw, 'apps__a@dev', String(saved[0])), 'utf8'),
      ).toBe('{"a":1}');
    },
  );
});
