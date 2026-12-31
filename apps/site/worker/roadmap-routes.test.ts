import { describe, expect, it, vi } from 'vitest';
import { PROD_HOSTNAME } from '@yawelo-idle/lockdown';
import { MAX_HOOK_BYTES } from './body';
import { api, hook, type SiteEnv } from './roadmap-routes';
import { ROADMAP_PATHS, UNREADABLE } from './routes';
import { standInForTimingSafeEqual } from './test-support/timing-safe-equal';

/**
 * The roadmap's routes (#341) in the unit suite (#1476): the roadmap tests
 * drive them inside workerd under Cloudflare's Vitest plugin, which the
 * coverage figure leaves out (Shyden, 2026-12-29), so the paths past a good
 * signature and the read API are counted here. The Durable Object is a stub
 * that records what it was asked.
 */
standInForTimingSafeEqual();

const SECRET = 'the shared webhook secret';
const BOARD = { id: 'PVT_board', repo: 'shyden-labs/game' };

interface Stub {
  changed: ReturnType<typeof vi.fn>;
  fetch: ReturnType<typeof vi.fn>;
  health: ReturnType<typeof vi.fn>;
  snapshot: ReturnType<typeof vi.fn>;
}

function world(snapshot: unknown = { version: 3 }): {
  env: SiteEnv;
  stub: Stub;
  ctx: ExecutionContext;
  waited: Promise<unknown>[];
} {
  const stub: Stub = {
    changed: vi.fn(() => Promise.resolve()),
    fetch: vi.fn(() => Promise.resolve(new Response('live'))),
    health: vi.fn(() => Promise.resolve({ ok: true })),
    snapshot: vi.fn(() => Promise.resolve(snapshot)),
  };
  const env = {
    ROADMAP: { getByName: () => stub },
    ROADMAP_WEBHOOK_SECRET: SECRET,
    ROADMAP_BOARD_ID: BOARD.id,
    ROADMAP_REPO: BOARD.repo,
  } as unknown as SiteEnv;
  const waited: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => waited.push(promise),
  } as unknown as ExecutionContext;
  return { env, stub, ctx, waited };
}

async function signed(body: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(body)),
  );
  return `sha256=${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function delivery(event: string, body: string): Promise<Request> {
  return new Request('https://dev.example/hooks/github', {
    method: 'POST',
    body,
    headers: {
      'X-GitHub-Event': event,
      'X-Hub-Signature-256': await signed(body),
    },
  });
}

const ISSUE_EDITED = JSON.stringify({
  action: 'edited',
  repository: { full_name: BOARD.repo },
  issue: { number: 7, updated_at: '2026-12-31T11:00:00Z' },
});

describe('hook', () => {
  it('accepts a signed issue event from the board’s repository and asks the roadmap to read', async () => {
    const { env, stub, ctx, waited } = world();
    const response = await hook(
      await delivery('issues', ISSUE_EDITED),
      env,
      ctx,
    );
    expect(response.status).toBe(202);
    expect(waited).toHaveLength(1);
    expect(stub.changed).toHaveBeenCalledOnce();
    expect(stub.changed.mock.calls[0]?.[0]).toMatchObject({ number: 7 });
  });

  it('answers a signed ping with no content and no read', async () => {
    const { env, stub, ctx, waited } = world();
    const response = await hook(
      await delivery('ping', JSON.stringify({ zen: 'Speak like a human.' })),
      env,
      ctx,
    );
    expect(response.status).toBe(204);
    expect(waited).toHaveLength(0);
    expect(stub.changed).not.toHaveBeenCalled();
  });

  it('answers a signed event with no event name as one it ignores', async () => {
    const { env, stub, ctx } = world();
    const request = await delivery('issues', ISSUE_EDITED);
    request.headers.delete('X-GitHub-Event');
    const response = await hook(request, env, ctx);
    expect(response.status).toBe(204);
    expect(stub.changed).not.toHaveBeenCalled();
  });

  it('refuses a signed body that is not JSON with 400', async () => {
    const { env, stub, ctx } = world();
    const response = await hook(
      await delivery('issues', '{not json'),
      env,
      ctx,
    );
    expect(response.status).toBe(400);
    expect(stub.changed).not.toHaveBeenCalled();
  });

  it('refuses any method but POST with 405, naming POST', async () => {
    const { env, ctx } = world();
    const response = await hook(
      new Request('https://dev.example/hooks/github'),
      env,
      ctx,
    );
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
  });

  it('refuses a declared length that is not a number with 400, before reading', async () => {
    const { env, ctx } = world();
    const request = await delivery('issues', ISSUE_EDITED);
    const response = await hook(
      new Request(request, {
        headers: {
          ...Object.fromEntries(request.headers),
          'Content-Length': 'many',
        },
      }),
      env,
      ctx,
    );
    expect(response.status).toBe(400);
  });

  it('refuses a declared length past the cap with 413, before reading', async () => {
    const { env, ctx } = world();
    const request = await delivery('issues', ISSUE_EDITED);
    const response = await hook(
      new Request(request, {
        headers: {
          ...Object.fromEntries(request.headers),
          'Content-Length': String(10 ** 9),
        },
      }),
      env,
      ctx,
    );
    expect(response.status).toBe(413);
  });

  it('refuses a body that streams past the cap with no declared length, with 413', async () => {
    const { env, stub, ctx } = world();
    const chunk = new Uint8Array(MAX_HOOK_BYTES + 1);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const response = await hook(
      new Request('https://dev.example/hooks/github', {
        method: 'POST',
        body,
        duplex: 'half',
      } as RequestInit),
      env,
      ctx,
    );
    expect(response.status).toBe(413);
    expect(stub.changed).not.toHaveBeenCalled();
  });

  it('refuses a POST with no body, since nothing was signed, with 401', async () => {
    const { env, ctx } = world();
    const response = await hook(
      new Request('https://dev.example/hooks/github', { method: 'POST' }),
      env,
      ctx,
    );
    expect(response.status).toBe(401);
  });

  it('refuses a body signed with another secret with 401', async () => {
    const { env, stub, ctx } = world();
    const request = await delivery('issues', ISSUE_EDITED);
    const response = await hook(
      request,
      { ...env, ROADMAP_WEBHOOK_SECRET: 'another secret' },
      ctx,
    );
    expect(response.status).toBe(401);
    expect(stub.changed).not.toHaveBeenCalled();
  });
});

describe('api', () => {
  const on = (host: string, path: string, method = 'GET'): Request =>
    new Request(`https://${host}${path}`, { method });

  it('serves the health report on a private host, never stored', async () => {
    const { env, stub } = world();
    const response = await api(on('dev.example', ROADMAP_PATHS.health), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect(stub.health).toHaveBeenCalledOnce();
  });

  it('hides the health report on the public host', async () => {
    const { env, stub } = world();
    const response = await api(on(PROD_HOSTNAME, ROADMAP_PATHS.health), env);
    expect(response.status).toBe(404);
    expect(stub.health).not.toHaveBeenCalled();
  });

  it('hands the live socket path to the roadmap itself', async () => {
    const { env, stub } = world();
    const response = await api(on(PROD_HOSTNAME, ROADMAP_PATHS.live), env);
    expect(await response.text()).toBe('live');
    expect(stub.fetch).toHaveBeenCalledOnce();
  });

  it('serves the snapshot, never stored', async () => {
    const { env } = world({ version: 3 });
    const response = await api(
      on(PROD_HOSTNAME, ROADMAP_PATHS.snapshot, 'HEAD'),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('says the roadmap could not be read, with 503, before any read has worked', async () => {
    const { env } = world(null);
    const response = await api(on(PROD_HOSTNAME, ROADMAP_PATHS.snapshot), env);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: UNREADABLE });
  });

  it('refuses a write method on the read API', async () => {
    const { env, stub } = world();
    const response = await api(
      on(PROD_HOSTNAME, ROADMAP_PATHS.snapshot, 'POST'),
      env,
    );
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
    expect(stub.snapshot).not.toHaveBeenCalled();
  });
});
