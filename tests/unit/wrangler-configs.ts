import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unstable_readConfig } from 'wrangler';

/**
 * The dev deploy configs: three Workers (the holding page's dev copy went
 * in #1178).
 * dev-config.test.ts reads these three by name; that they are every wrangler
 * config in the repo is a walk of the tree, held by the guards suite
 * (tests/guards/wrangler-configs.test.ts, #530).
 */
export const WRANGLER_CONFIGS = [
  'apps/site/wrangler.jsonc',
  'apps/sync-worker/wrangler.jsonc',
  'apps/web/wrangler.jsonc',
] as const;

/**
 * The production deploy configs: the front door (#784), a bindingless
 * forwarding Worker that door-config.test.ts reads, and the holding page
 * (#621), an assets-only Worker that prod-config.test.ts reads, and the API
 * reserve (#1013), another that api-reserve.test.ts reads, and the production
 * site Worker (#425), which prod-site-config.test.ts reads. All are in
 * the production account; the guards suite's walk counts them with the dev
 * configs.
 */
export const PROD_WRANGLER_CONFIGS = [
  'apps/door/wrangler.jsonc',
  'apps/site/holding/wrangler.jsonc',
  'apps/site/prod/wrangler.jsonc',
  'apps/sync-worker/reserve/wrangler.jsonc',
] as const;

/**
 * The TEST deploy configs (#784 AC2): the holding page's locked-down copy in
 * the non-PROD account, deployed from each release/* cut by deploy-test.yml
 * and read by test-environment.test.ts.
 */
export const TEST_WRANGLER_CONFIGS = [
  'apps/site/holding-test/wrangler.jsonc',
] as const;

/** Every wrangler config under `dir`, found on disk rather than listed. */
export function wranglerConfigsOnDisk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return wranglerConfigsOnDisk(path);
    return /^wrangler\.(jsonc?|toml)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * The fields these guards read, declared here rather than imported: wrangler's
 * own `Config` type comes from `@cloudflare/workers-utils`, which it bundles
 * without shipping its declarations, so it does not resolve.
 */
export interface DeployConfig {
  name: string;
  main: string | undefined;
  workers_dev: unknown;
  preview_urls: unknown;
  routes: unknown;
  assets: Record<string, unknown> | undefined;
  vars: Record<string, unknown>;
  d1_databases: unknown;
  r2_buckets: unknown;
  kv_namespaces: unknown;
  services: unknown;
  durable_objects: unknown;
  migrations: unknown;
  triggers: unknown;
  observability: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function readDeployConfig(path: string): DeployConfig {
  const raw: unknown = unstable_readConfig({ config: path });
  if (!isRecord(raw)) throw new Error(`${path}: not a config object`);
  const {
    name,
    main,
    workers_dev,
    preview_urls,
    routes,
    assets,
    vars,
    d1_databases,
    r2_buckets,
    kv_namespaces,
    services,
    durable_objects,
    migrations,
    triggers,
    observability,
  } = raw;
  if (typeof name !== 'string') throw new Error(`${path}: no name`);
  if (main !== undefined && typeof main !== 'string')
    throw new Error(`${path}: main is not a path`);
  if (assets !== undefined && !isRecord(assets))
    throw new Error(`${path}: assets is not an object`);
  if (!isRecord(vars)) throw new Error(`${path}: vars is not an object`);
  return {
    name,
    main,
    workers_dev,
    preview_urls,
    routes,
    assets,
    vars,
    d1_databases,
    r2_buckets,
    kv_namespaces,
    services,
    durable_objects,
    migrations,
    triggers,
    observability,
  };
}
