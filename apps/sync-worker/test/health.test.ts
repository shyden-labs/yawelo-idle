import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { throughDoor } from './door';
import { INJECTED, SYNC } from './server';

/**
 * The dev sync Worker, as `cf build` built it, served by Cloudflare's test
 * server on workerd and a real local D1 (spec §12.4, #1238). Every case runs
 * inside workerd (#506).
 *
 * Cases that need an environment no deploy has (another commit) go to a
 * second Worker in the same server: test/injected-worker.ts, which wraps the
 * real one and makes the change the `x-inject` header names. Its config is
 * dev's but for its name and entry point, which
 * tests/unit/sync-worker-config.test.ts holds.
 */
const server = createWorkerServer(SYNC, INJECTED);

const call = (path: string, init?: { readonly method: string }) =>
  server.fetch(`https://sync.test${path}`, throughDoor(init));

const inject = (change: string, path = '/health') =>
  server
    .getWorker('yawelo-idle-sync-injected')
    .fetch(
      `https://sync.test${path}`,
      throughDoor({ headers: { 'x-inject': change } }),
    );

beforeAll(async () => {
  await server.listen();
});

afterAll(async () => {
  await server.close();
});

describe('the injected Worker (test only)', () => {
  it('refuses a change it does not know, so a typo cannot pass unchanged', async () => {
    const response = await inject('comit=abc');
    expect(response.status).toBe(400);
    expect(await response.text()).toBe('unknown x-inject: comit=abc');
  });
});

describe('GET /health', () => {
  it('reports ok, the commit and a D1 that answers', async () => {
    const response = await call('/health');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      ok: true,
      commit: 'local',
      db: 'ok',
    });
  });

  it('reports the commit it was deployed with', async () => {
    const sha = 'd547bd669678987eb85b5807d1a26ea55eaeb987';
    const response = await inject(`commit=${sha}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ commit: sha });
  });

  it.each(['POST', 'PUT', 'DELETE', 'PATCH'])(
    'refuses %s, naming GET as the one method it allows',
    async (method) => {
      const response = await call('/health', { method });
      expect(response.status, method).toBe(405);
      expect(response.headers.get('allow'), method).toBe('GET');
    },
  );

  it.each(['/', '/healthz', '/health/', '/HEALTH', '/health/extra'])(
    'answers 404 for %s',
    async (path) => {
      const response = await call(path);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'not_found' });
    },
  );
});

describe('non-prod marking (#39)', () => {
  const host = (origin: string, path: string) =>
    server.fetch(`${origin}${path}`, throughDoor());

  it.each(['/health', '/missing'])(
    'marks %s noindex on the dev API host, with no password asked',
    async (path) => {
      const response = await host(
        'https://yawelo-idle-sync-dev.yawelo-idle-non-prod.workers.dev',
        path,
      );
      expect(response.status).not.toBe(401);
      expect(response.headers.get('x-robots-tag')).toBe(
        'noindex, nofollow, noarchive',
      );
    },
  );

  it('serves blocking robots.txt on the dev API host', async () => {
    const response = await host(
      'https://yawelo-idle-sync-dev.yawelo-idle-non-prod.workers.dev',
      '/robots.txt',
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('User-agent: *\nDisallow: /\n');
  });

  it('leaves the production API host unmarked, robots.txt included', async () => {
    const health = await host('https://api.yaweloidle.com', '/health');
    expect(health.status).toBe(200);
    expect(health.headers.get('x-robots-tag')).toBeNull();
    const robots = await host('https://api.yaweloidle.com', '/robots.txt');
    expect(robots.status).toBe(404);
    expect(robots.headers.get('x-robots-tag')).toBeNull();
  });
});
