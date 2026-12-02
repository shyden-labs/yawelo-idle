import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../apps/site/src/copy';
import { PROD_WRANGLER_CONFIGS, readDeployConfig } from './wrangler-configs';

/**
 * The production site Worker (#425): yaweloidle.com, the live roadmap's
 * routes run through the Worker and every other path is a static file of the
 * coming-soon site, which never invokes it. Configs are read the way wrangler
 * reads them (comments stripped), so no comment can satisfy or trip a pin.
 */
const ROOT = new URL('../..', import.meta.url).pathname;
const PROD = 'apps/site/prod/wrangler.jsonc';
const prod = () => readDeployConfig(join(ROOT, PROD));
const dev = () => readDeployConfig(join(ROOT, 'apps/site/wrangler.jsonc'));

describe('the production site Worker’s config (#425 AC1)', () => {
  it('is a production config', () => {
    expect(PROD_WRANGLER_CONFIGS).toContain(PROD);
  });

  it('is the Worker yawelo-idle-site', () => {
    expect(prod().name).toBe('yawelo-idle-site');
  });

  it('is reached only at yaweloidle.com, as a Custom Domain, with no workers.dev or preview address', () => {
    const config = prod();
    expect({
      routes: config.routes,
      workers_dev: config.workers_dev,
      preview_urls: config.preview_urls,
    }).toEqual({
      routes: [{ pattern: 'yaweloidle.com', custom_domain: true }],
      workers_dev: false,
      preview_urls: false,
    });
  });

  it('runs the production entry module', () => {
    expect(prod().main).toBe(join(ROOT, 'apps/site/worker/prod.ts'));
  });

  it('binds the Roadmap Durable Object as ROADMAP', () => {
    expect(prod().durable_objects).toEqual({
      bindings: [{ name: 'ROADMAP', class_name: 'Roadmap' }],
    });
  });

  it('creates the Roadmap class on SQLite storage, the only kind Workers Free allows', () => {
    expect(prod().migrations).toEqual([
      { tag: 'v1', new_sqlite_classes: ['Roadmap'] },
    ]);
  });

  it('follows the same board, App and repository as dev', () => {
    const { vars } = prod();
    const want = dev().vars;
    expect({
      ROADMAP_APP_ID: vars['ROADMAP_APP_ID'],
      ROADMAP_BOARD_ID: vars['ROADMAP_BOARD_ID'],
      ROADMAP_BOARD_TITLE: vars['ROADMAP_BOARD_TITLE'],
      ROADMAP_REPO: vars['ROADMAP_REPO'],
    }).toEqual({
      ROADMAP_APP_ID: want['ROADMAP_APP_ID'],
      ROADMAP_BOARD_ID: want['ROADMAP_BOARD_ID'],
      ROADMAP_BOARD_TITLE: want['ROADMAP_BOARD_TITLE'],
      ROADMAP_REPO: want['ROADMAP_REPO'],
    });
  });

  it('binds no game, database, bucket, store or schedule', () => {
    const config = prod();
    expect({
      services: config.services,
      d1_databases: config.d1_databases,
      r2_buckets: config.r2_buckets,
      kv_namespaces: config.kv_namespaces,
      triggers: config.triggers,
    }).toEqual({
      services: [],
      d1_databases: [],
      r2_buckets: [],
      kv_namespaces: [],
      // Stated empty, so a deploy clears any old cron (#1188).
      triggers: { crons: [] },
    });
  });
});

describe('the production site Worker’s files (#425 AC2)', () => {
  it('serves the built production pages, with their own 404 page', () => {
    const { assets } = prod();
    expect({
      directory: assets?.['directory'],
      binding: assets?.['binding'],
      not_found_handling: assets?.['not_found_handling'],
    }).toEqual({
      // Relative to this config, as wrangler reads it: apps/site/dist-prod.
      directory: '../dist-prod',
      binding: 'ASSETS',
      not_found_handling: '404-page',
    });
  });

  it('runs the Worker first only on the roadmap pages, the API and the webhook', () => {
    expect(prod().assets?.['run_worker_first']).toEqual([
      '/roadmap',
      '/id/roadmap',
      '/api/*',
      '/hooks/github',
    ]);
  });
});

describe('production has no dev gate (#425 AC3)', () => {
  it('declares no door requirement in production', () => {
    expect(prod().vars['DOOR_REQUIRED']).toBeUndefined();
  });

  it('keeps dev behind its door', () => {
    expect(dev().vars['DOOR_REQUIRED']).toBe('true');
  });

  it('keeps dev at its own workers.dev Worker, with no route', () => {
    const config = dev();
    expect({
      name: config.name,
      workers_dev: config.workers_dev,
      routes: config.routes,
    }).toEqual({
      name: 'yawelo-idle-site-dev',
      workers_dev: true,
      routes: undefined,
    });
  });
});

describe('the coming-soon page’s link to the roadmap (#425 AC6)', () => {
  it('uses the English words Shyden approved on 2026-11-29', () => {
    expect(COPY.en.roadmapLink).toBe('Follow the progress');
  });

  it('uses the Indonesian read back by Google on 2026-11-29', () => {
    expect(COPY.id.roadmapLink).toBe('Ikuti perkembangannya');
  });
});
