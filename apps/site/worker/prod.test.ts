import { describe, expect, it, vi } from 'vitest';
import worker from './prod';
import { HOOK_PATH, PRIVATE_PATHS, ROADMAP_PATHS, UNREADABLE } from './routes';

/**
 * The production site Worker (#425 AC2, AC3), in-process: production runs it
 * only on the roadmap pages, `/api/*` and the webhook (apps/site/
 * cloudflare.config.ts), with no door, no game and no support form. Its Durable
 * Object and files are stand-ins; what is judged is the answer the Worker
 * builds for each path.
 */

// The roadmap's Durable Object class is the only workerd module the Worker
// imports; a bare stand-in is enough, since the stub below answers for it.
vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    readonly ctx: unknown;
    readonly env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

type Fetch = typeof worker.fetch;
type Env = Parameters<Fetch>[1];
type Context = Parameters<Fetch>[2];

const HOST = 'https://yaweloidle.com';
const BOARD = { milestones: [] };

/** Production's bindings: the board's stub and the built files, nothing else. */
function production(snapshot: unknown = BOARD) {
  const board = {
    snapshot: vi.fn(() => Promise.resolve(snapshot)),
    health: vi.fn(() => Promise.resolve({ healthy: true })),
    fetch: vi.fn(() => Promise.resolve(new Response('socket'))),
    changed: vi.fn(() => Promise.resolve()),
  };
  const files = {
    fetch: vi.fn((request: Request) =>
      Promise.resolve(new Response(`file ${new URL(request.url).pathname}`)),
    ),
  };
  const env = {
    ROADMAP: { getByName: () => board },
    ASSETS: files,
    ROADMAP_BOARD_ID: 'PVT_kwDOEOcG584BlRWb',
    ROADMAP_REPO: 'shyden-labs/yawelo-idle',
  } as unknown as Env;
  return { env, board, files };
}

const ctx = { waitUntil: vi.fn() } as unknown as Context;

const ask = (env: Env, path: string, init?: RequestInit): Promise<Response> =>
  worker.fetch(
    new Request(`${HOST}${path}`, init) as Parameters<Fetch>[0],
    env,
    ctx,
  );

describe('the production site Worker’s webhook (#425 AC2)', () => {
  it('refuses an unsigned delivery when no webhook secret is set', async () => {
    const { env } = production();
    const answer = await ask(env, HOOK_PATH, { method: 'POST', body: '{}' });
    expect(answer.status).toBe(401);
  });

  it('accepts only POST', async () => {
    const { env } = production();
    const answer = await ask(env, HOOK_PATH);
    expect({
      status: answer.status,
      allow: answer.headers.get('Allow'),
    }).toEqual({ status: 405, allow: 'POST' });
  });
});

describe('the production site Worker’s roadmap API (#425 AC2)', () => {
  it('serves the held board, never cached, with no door', async () => {
    const { env } = production();
    const answer = await ask(env, ROADMAP_PATHS.snapshot);
    expect({
      status: answer.status,
      cache: answer.headers.get('Cache-Control'),
      body: await answer.json(),
    }).toEqual({ status: 200, cache: 'no-store', body: BOARD });
  });

  it('answers 503, naming nothing internal, before any good read', async () => {
    const { env } = production(null);
    const answer = await ask(env, ROADMAP_PATHS.snapshot);
    expect({ status: answer.status, body: await answer.json() }).toEqual({
      status: 503,
      body: { error: UNREADABLE },
    });
  });

  it('refuses a write to the board', async () => {
    const { env } = production();
    const answer = await ask(env, ROADMAP_PATHS.snapshot, { method: 'POST' });
    expect(answer.status).toBe(405);
  });

  it('passes the live socket to the board', async () => {
    const { env, board } = production();
    const answer = await ask(env, ROADMAP_PATHS.live);
    expect({
      text: await answer.text(),
      calls: board.fetch.mock.calls.length,
    }).toEqual({ text: 'socket', calls: 1 });
  });
});

describe('the production site Worker keeps the private paths private (#425 AC2, #846)', () => {
  it('answers 404 for the roadmap’s health, without asking the board', async () => {
    const { env, board } = production();
    const answer = await ask(env, ROADMAP_PATHS.health);
    expect({
      status: answer.status,
      asked: board.health.mock.calls.length,
    }).toEqual({ status: 404, asked: 0 });
  });

  it('answers 404 for the private API docs, without reading a file', async () => {
    const { env, files } = production();
    const answer = await ask(env, PRIVATE_PATHS.docs);
    expect({
      status: answer.status,
      read: files.fetch.mock.calls.length,
    }).toEqual({ status: 404, read: 0 });
  });

  it('answers 404 for the private API spec', async () => {
    const { env } = production();
    const answer = await ask(env, PRIVATE_PATHS.spec);
    expect(answer.status).toBe(404);
  });
});

describe('the production site Worker’s pages (#425 AC2)', () => {
  it('serves the roadmap page from the built files, never cached', async () => {
    const { env } = production(null);
    const answer = await ask(env, '/roadmap');
    expect({
      body: await answer.text(),
      cache: answer.headers.get('Cache-Control'),
    }).toEqual({ body: 'file /roadmap', cache: 'no-store' });
  });

  it('serves the Indonesian roadmap page from the built files', async () => {
    const { env } = production(null);
    const answer = await ask(env, '/id/roadmap');
    expect(await answer.text()).toBe('file /id/roadmap');
  });

  it('hands any other API path to the built files, whose 404 page answers', async () => {
    const { env } = production();
    const answer = await ask(env, '/api/nothing-here');
    expect(await answer.text()).toBe('file /api/nothing-here');
  });
});

/**
 * The coming-soon page's policy (holding/public/_headers), plus the live
 * map's reads; both admit the visit counter's beacon, which the page adds
 * itself and which reports to cloudflareinsights.com (#1567).
 */
const ROADMAP_POLICY =
  "default-src 'none'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js; style-src 'self'; img-src 'self'; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

describe('the production roadmap pages’ headers (#425 AC7)', () => {
  it('sets a content security policy reading only its own origin', async () => {
    const { env } = production(null);
    const answer = await ask(env, '/roadmap');
    expect(answer.headers.get('Content-Security-Policy')).toBe(ROADMAP_POLICY);
  });

  it('sets the same policy on the Indonesian page', async () => {
    const { env } = production(null);
    const answer = await ask(env, '/id/roadmap');
    expect(answer.headers.get('Content-Security-Policy')).toBe(ROADMAP_POLICY);
  });

  it('stops MIME sniffing, referrer leaks and every powerful browser feature', async () => {
    const { env } = production(null);
    const answer = await ask(env, '/roadmap');
    expect({
      nosniff: answer.headers.get('X-Content-Type-Options'),
      referrer: answer.headers.get('Referrer-Policy'),
      permissions: answer.headers.get('Permissions-Policy'),
    }).toEqual({
      nosniff: 'nosniff',
      referrer: 'no-referrer',
      permissions:
        'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    });
  });

  it('leaves any other file’s headers to the built files', async () => {
    const { env } = production();
    const answer = await ask(env, '/api/nothing-here');
    expect(answer.headers.get('Content-Security-Policy')).toBeNull();
  });
});
