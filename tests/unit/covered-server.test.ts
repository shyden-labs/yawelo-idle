import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestServer } from '@cloudflare/test-server';
import { describe, expect, it } from 'vitest';
import { coveredServer, type ServerFactory } from '../support/covered-server';
import { builtProject, workerOutput } from '../support/worker-builds';

/**
 * The Worker suites' test server (#1238): each Worker named as
 * `<project>@<mode>` is served from its build, and under coverage its counts
 * are saved when the server closes or resets.
 */
type Call = { method: string; options?: unknown };

function fakeServer(
  coverage: Record<string, string> = {},
  answer: Response = new Response('fetched'),
) {
  const calls: Call[] = [];
  const create = ((options: unknown) => {
    calls.push({ method: 'create', options });
    const step = (method: string) => () => {
      calls.push({ method });
      return Promise.resolve();
    };
    return {
      fetch: () => Promise.resolve(answer),
      getWorker: (name: string) => ({
        fetch: () => Promise.resolve(answer),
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

/**
 * Each answer is held whole (#1273): miniflare hands back a copy that shares
 * its body with a response nothing holds, and undici cancels that body when
 * the first response is garbage collected.
 */
describe('coveredServer’s answers', () => {
  const routes = [
    ['server.fetch', 'without coverage'],
    ['server.fetch', 'under coverage'],
    ['getWorker().fetch', 'without coverage'],
    ['getWorker().fetch', 'under coverage'],
  ] as const;

  /** What one request gets back from a server whose Worker sends `answer`. */
  const fetched = (
    answer: Response,
    [route, coverage]: (typeof routes)[number],
  ): ReturnType<TestServer['fetch']> => {
    const { create } = fakeServer({}, answer);
    const server = coveredServer([{ worker: 'apps/a@dev' }], {
      create,
      dir: builds({ 'apps/a@dev': 'a-dev' }),
      raw: coverage === 'under coverage' ? 'never-written' : undefined,
    });
    const from = route === 'server.fetch' ? server : server.getWorker('a-dev');
    return from.fetch('https://a.test/');
  };

  it.each(routes)(
    'keep their body when the first response is collected: %s, %s',
    async (...how) => {
      const answer = Response.json(
        { error: 'too_many_requests' },
        {
          status: 429,
          statusText: 'Slow down',
          headers: { 'retry-after': '60' },
        },
      );

      const held = await fetched(answer, how);
      // What undici does to the first response's body on collection.
      if (!answer.bodyUsed) await answer.body?.cancel();

      expect({
        status: held.status,
        statusText: held.statusText,
        headers: [...held.headers],
        body: await held.json(),
      }).toEqual({
        status: 429,
        statusText: 'Slow down',
        headers: [
          ['content-type', 'application/json'],
          ['retry-after', '60'],
        ],
        body: { error: 'too_many_requests' },
      });
    },
  );

  it.each(routes)(
    'pass through untouched with no body, as a WebSocket’s has none: %s, %s',
    async (...how) => {
      const answer = new Response(null, { status: 204 });

      expect(await fetched(answer, how)).toBe(answer);
    },
  );
});
