/**
 * The site Worker as the roadmap tests run it (#341), in
 * Cloudflare's test server (#506, #1238): the real handler and the real `Roadmap`, with two test-only
 * changes no deploy has. Its config is the site's `roadmap-test` mode, held
 * equal to dev's by tests/unit/site-worker-config.test.ts.
 *
 * - Every `fetch` to api.github.com goes to the fake GitHub the test file
 *   set with `useFakeGitHub` (#1476): under Cloudflare's Vitest plugin the
 *   tests and this Worker share one isolate, so nothing reaches GitHub and the
 *   fake judges what GitHub would. With no fake set, the fetch throws.
 * - `Roadmap.now()` reads a clock a test sets (`setClock`), kept in the
 *   object's own storage so an eviction cannot reset it; unset, it is the
 *   real clock. `settled()` waits for a read a visit started (#1074).
 * - A fetch finishes once its `waitUntil` work has settled.
 * - `verifySignature` is callable over RPC, so its tests run it where it
 *   runs: `crypto.subtle.timingSafeEqual` is workerd's, not Node's.
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import site, { Roadmap as SiteRoadmap } from '../../worker/index';
import { verifySignature } from '../../worker/webhook';

type FakeGitHub = (request: Request) => Promise<Response>;
let fakeGitHub: FakeGitHub | undefined;

/** Sends every api.github.com `fetch` to `fake`; `undefined` lets none out. */
export function useFakeGitHub(fake: FakeGitHub | undefined): void {
  fakeGitHub = fake;
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (new URL(request.url).hostname !== 'api.github.com')
    return realFetch(request);
  if (fakeGitHub === undefined)
    throw new Error('no fake GitHub is set: no request may reach GitHub');
  // GitHub answers over a network, never in the turn it was asked: one timer
  // turn lets the events already queued at the Roadmap run meanwhile, as they
  // do in production. Answered in the same turn, a burst of webhooks read the
  // board once each (#1476: 10 reads for 10 events, in workerd).
  await new Promise((resolve) => setTimeout(resolve, 0));
  return fakeGitHub(request);
};

const CLOCK = 'test-clock';
const VERSION = 'test-version';

export class Roadmap extends SiteRoadmap {
  override now(): number {
    return this.ctx.storage.kv.get<number>(CLOCK) ?? super.now();
  }

  /** Resolves once the read a visit started, if any, has ended (#1074). */
  async settled(): Promise<void> {
    await this.refreshing;
  }

  override version(): string {
    return this.ctx.storage.kv.get<string>(VERSION) ?? super.version();
  }

  /** Makes this object run as Worker version `id`, as a deploy would (#1074). */
  setVersion(id: string): void {
    this.ctx.storage.kv.put(VERSION, id);
  }

  /** Moves this object's clock to `at` (ms since the epoch). */
  setClock(at: number): void {
    this.ctx.storage.kv.put(CLOCK, at);
  }
}

/**
 * `ctx` with every `waitUntil` promise also collected, so the handler below
 * can finish only once that work has settled, as `waitOnExecutionContext`
 * let the in-workerd tests wait: a test then reads what a webhook's read did,
 * or that it did nothing, with no poll.
 */
function tracking(ctx: ExecutionContext): {
  ctx: ExecutionContext;
  settled: () => Promise<unknown>;
} {
  const pending: Promise<unknown>[] = [];
  const tracked = new Proxy(ctx, {
    get(target, key) {
      if (key === 'waitUntil')
        return (promise: Promise<unknown>) => {
          pending.push(promise);
          target.waitUntil(promise);
        };
      const value: unknown = Reflect.get(target, key);
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(target)
        : value;
    },
  });
  return { ctx: tracked, settled: () => Promise.allSettled(pending) };
}

type SiteEnv = Parameters<typeof site.fetch>[1];

export default class TestSite extends WorkerEntrypoint<SiteEnv> {
  override async fetch(request: Request): Promise<Response> {
    const work = tracking(this.ctx);
    const response = await site.fetch(
      request as Parameters<typeof site.fetch>[0],
      this.env,
      work.ctx,
    );
    await work.settled();
    return response;
  }

  verifySignature(
    ...args: Parameters<typeof verifySignature>
  ): ReturnType<typeof verifySignature> {
    return verifySignature(...args);
  }
}
