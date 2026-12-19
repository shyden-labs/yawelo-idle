/**
 * A built Worker in local workerd, with its outgoing requests answered by the
 * test (#784, #1238). The door suite runs its Worker this way, since
 * Cloudflare's test server cannot stand in for a Worker's outgoing requests.
 * The build is the one `scripts/build-workers.ts` kept; when it counts what
 * runs (#1093), the counts are saved to `<raw>/<key>/` before it stops.
 */
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Miniflare, MiniflareOptions } from 'miniflare';
import { builtProject, workerKey, workerOutput } from './worker-builds';

type WorkerOptions = Extract<
  MiniflareOptions,
  { workers: unknown }
>['workers'][number];
type Config = WorkerOptions['config'];
type Outbound = Extract<
  NonNullable<NonNullable<WorkerOptions['dev']>['outboundService']>,
  { type: 'fetcher' }
>['handler'];

export interface BuiltWorker {
  /** The Worker, as `<project>@<mode>`. */
  readonly worker: string;
  /** Test values for the bindings it declares. */
  readonly env: NonNullable<Config['env']>;
  readonly outbound: Outbound;
  readonly onLog: NonNullable<MiniflareOptions['handleStructuredLogs']>;
}

/** The build's settings, with the modules its folder holds. */
function builtConfig(project: string, worker: string): Config {
  const output = workerOutput(project);
  const file = join(output, 'worker.config.json');
  if (!existsSync(file))
    throw new Error(
      `${worker} is not built: run node scripts/build-workers.ts`,
    );
  const config = JSON.parse(readFileSync(file, 'utf8')) as Config & {
    manifest: { mainModule: string };
  };
  const bundle = join(output, 'bundle');
  return {
    ...config,
    manifest: {
      mainModule: config.manifest.mainModule,
      modules: Object.fromEntries(
        readdirSync(bundle)
          .filter((name) => name.endsWith('.js'))
          .map((name) => [
            name,
            {
              type: 'esm' as const,
              contents: readFileSync(join(bundle, name), 'utf8'),
            },
          ]),
      ),
    },
  };
}

export async function startBuiltWorker(
  { worker, env, outbound, onLog }: BuiltWorker,
  deps: {
    create: (options: MiniflareOptions) => Miniflare;
    dir: string;
    raw: string | undefined;
  },
): Promise<Miniflare> {
  const { create, dir, raw } = deps;
  const config = builtConfig(builtProject(dir, worker), worker);
  const runtime = create({
    handleStructuredLogs: onLog,
    workers: [
      {
        config: { ...config, env: { ...config.env, ...env } },
        dev: { outboundService: { type: 'fetcher', handler: outbound } },
      },
    ],
  });
  await runtime.ready;
  if (raw === undefined) return runtime;

  const dispose = runtime.dispose.bind(runtime);
  runtime.dispose = async (): Promise<void> => {
    const counted = (await runtime.getWorker(config.name)) as unknown as {
      coverage(): Promise<string>;
    };
    const folder = join(raw, workerKey(worker));
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, `${randomUUID()}.json`),
      await counted.coverage(),
    );
    await dispose();
  };
  return runtime;
}
