/**
 * Cloudflare's test server for the Worker suites (#1238), each Worker served
 * from the build `scripts/build-workers.ts` kept. When those builds count what
 * runs (#1093), each Worker's counts are saved to `<raw>/<key>/` before the
 * server closes or resets, for `scripts/worker-coverage-report.ts` to add up.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  createTestServer,
  TestServer,
  TestServerOptions,
} from '@cloudflare/test-server';
import { builtProject, workerKey, workerOutput } from './worker-builds';

export type ServerFactory = typeof createTestServer;

type ProjectInput = Extract<
  TestServerOptions['workers'][number],
  { projectDir: unknown }
>;

/** A Worker to serve, as `<project>@<mode>`, and its test values. */
export interface ServedWorker {
  readonly worker: string;
  readonly envOverrides?: NonNullable<ProjectInput['envOverrides']>;
}

/** The name a built Worker is deployed under, which the server knows it by. */
function deployedName(project: string, worker: string): string {
  const config = join(workerOutput(project), 'worker.config.json');
  if (!existsSync(config))
    throw new Error(
      `${worker} is not built: run node scripts/build-workers.ts`,
    );
  return (JSON.parse(readFileSync(config, 'utf8')) as { name: string }).name;
}

type Fetch = TestServer['fetch'];
type Answer = Awaited<ReturnType<Fetch>>;

/**
 * The same `fetch`, each answer's body already read (#1273). miniflare returns
 * `new Response(response.body, response)` and drops the response it copied;
 * undici cancels a dropped response's body when it is garbage collected, so a
 * test that awaits anything before it reads could find the body gone. An
 * answer with no body, a WebSocket's included, is passed on as it came.
 */
function held(fetch: Fetch): Fetch {
  return async (input, init) => {
    const answer = await fetch(input, init);
    if (answer.body === null) return answer;
    const { status, statusText } = answer;
    // The class it came as: miniflare's own, not the global one.
    const Held = answer.constructor as new (
      body: ArrayBuffer,
      init: { status: number; statusText: string; headers: string[][] },
    ) => Answer;
    const headers = [...answer.headers];
    return new Held(await answer.arrayBuffer(), {
      status,
      statusText,
      headers,
    });
  };
}

/** The server, every way to fetch from it holding the answers' bodies. */
function holdingBodies(server: TestServer): TestServer {
  return {
    ...server,
    fetch: held(server.fetch),
    getWorker: (name) => {
      const worker = server.getWorker(name);
      return { ...worker, fetch: held(worker.fetch) };
    },
  };
}

export function coveredServer(
  workers: readonly ServedWorker[],
  deps: { create: ServerFactory; dir: string; raw: string | undefined },
): TestServer {
  const { create, dir, raw } = deps;
  const served = workers.map(({ worker, ...input }) => {
    const projectDir = builtProject(dir, worker);
    return {
      key: workerKey(worker),
      name: deployedName(projectDir, worker),
      input: { projectDir, ...input },
    };
  });
  const inner = holdingBodies(
    create({ workers: served.map(({ input }) => input) }),
  );
  if (raw === undefined) return inner;

  /** Every Worker's counts, one new file each. */
  const save = async (): Promise<void> => {
    for (const { key, name } of served) {
      const worker = await inner
        .getWorker(name)
        .getExport<{ coverage(): Promise<string> }>();
      const folder = join(raw, key);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        join(folder, `${randomUUID()}.json`),
        await worker.coverage(),
      );
    }
  };
  return {
    ...inner,
    // A reset restarts the Workers, and their counts with them.
    reset: async () => {
      await save();
      await inner.reset();
    },
    close: async () => {
      await save();
      await inner.close();
    },
  };
}
