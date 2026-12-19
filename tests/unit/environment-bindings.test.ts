import { describe, expect, it } from 'vitest';
import doorConfig from '../../apps/door/cloudflare.config';
import siteConfig from '../../apps/site/cloudflare.config';
import syncConfig from '../../apps/sync-worker/cloudflare.config';
import gameConfig from '../../apps/web/cloudflare.config';

/**
 * #784 AC1(a): DEV and TEST share one Cloudflare account, and a Worker Editor
 * can deploy a binding without any permission on what it binds, so no Worker
 * may be bound to another environment's database, store or Worker. TEST holds
 * testers' real data, so DEV bound to TEST counts the same as DEV bound to
 * PROD. An environment is read from the name: `-dev`, `-test`, else production.
 */
interface Binding {
  readonly type: string;
  readonly name?: unknown;
  readonly worker?: unknown;
  readonly id?: unknown;
}
interface Worker {
  readonly name: string;
  readonly env?: Readonly<Record<string, Binding>>;
}

/** Bindings that reach nothing outside the Worker. */
const INERT = new Set(['assets', 'secret', 'text', 'version-metadata']);

const environmentOf = (name: string): string =>
  /-(dev|test)$/.exec(name)?.[1] ?? 'production';

/** Each binding that reaches outside the Worker's environment, as a sentence. */
function crossed({ name, env = {} }: Worker): string[] {
  return Object.entries(env).flatMap(([key, binding]) => {
    if (INERT.has(binding.type)) return [];
    const target = binding.worker ?? binding.name;
    // Bound by id alone, or of a kind with no name: unread is unjudged.
    if (typeof target !== 'string')
      return [`${name}: ${key} (${binding.type}) names nothing to judge`];
    const tracked =
      binding.id === undefined ? [] : [`${name}: ${key} carries a tracked id`];
    return environmentOf(target) === environmentOf(name)
      ? tracked
      : [...tracked, `${name}: ${key} reaches ${target}`];
  });
}

const DEPLOYED = [
  ['door', 'prod', doorConfig],
  ['site', 'dev', siteConfig],
  ['site', 'holding', siteConfig],
  ['site', 'holding-test', siteConfig],
  ['site', 'prod', siteConfig],
  ['sync-worker', 'dev', syncConfig],
  ['sync-worker', 'reserve', syncConfig],
  ['web', 'dev', gameConfig],
] as const;

describe('every deployed Worker is bound to its own environment (#784 AC1a)', () => {
  it.each(DEPLOYED)('apps/%s in mode %s', (_app, mode, config) => {
    expect(crossed(config({ mode, isPreview: false }).worker)).toEqual([]);
  });
});

describe('a binding to another environment is found', () => {
  const d1 = (name: string) => ({ DB: { type: 'd1', name } });
  it.each<[string, Worker, string]>([
    [
      'a dev Worker on production’s database',
      { name: 'a-dev', env: d1('b') },
      'a-dev: DB reaches b',
    ],
    [
      'a dev Worker on TEST’s database',
      { name: 'a-dev', env: d1('b-test') },
      'a-dev: DB reaches b-test',
    ],
    [
      'a production Worker calling a dev one',
      { name: 'a', env: { GAME: { type: 'worker', worker: 'b-dev' } } },
      'a: GAME reaches b-dev',
    ],
    [
      'a store bound by id alone',
      { name: 'a-dev', env: { KV: { type: 'kv', id: 'x' } } },
      'a-dev: KV (kv) names nothing to judge',
    ],
    [
      'a database whose id is written in the config',
      { name: 'a-dev', env: { DB: { type: 'd1', name: 'b-dev', id: 'x' } } },
      'a-dev: DB carries a tracked id',
    ],
  ])('%s', (_case, worker, problem) => {
    expect(crossed(worker)).toEqual([problem]);
  });
});
