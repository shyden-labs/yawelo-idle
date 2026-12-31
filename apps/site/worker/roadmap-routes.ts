/**
 * The live roadmap's own routes (#341), shared by the dev site Worker
 * (index.ts) and the production one (prod.ts, #425): the signed webhook and
 * the read API. Kept out of both entry modules because a Worker's entry may
 * export only handlers: workerd refuses any other export at startup
 * (measured, #332).
 */
import type { RoadmapEnv } from './roadmap';
import { ROADMAP_PATHS, servesPrivate, UNREADABLE } from './routes';
import { classifyEvent, verifySignature } from './webhook';
import { eventWitness } from './witness';
import { declaredLengthInvalid, declaredOverCap, readUpToCap } from './body';

export interface SiteEnv extends RoadmapEnv {
  /** A secret a deploy can arrive without; absent means refused. */
  readonly ROADMAP_WEBHOOK_SECRET?: string;
  /** This environment's door secret (#784), which every door request carries. */
  readonly DOOR_SECRET?: string;
}

export const roadmap = (env: SiteEnv) => env.ROADMAP.getByName('board');

export const noStore = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** `/hooks/github`: signature first, then only this board's events cause a read. */
export async function hook(
  request: Request,
  env: SiteEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  // A declared length is refused before reading: 400 if it is not a number
  // (RFC 9110 section 8.6), 413 if it passes the cap.
  if (declaredLengthInvalid(request.headers))
    return new Response(null, { status: 400 });
  if (declaredOverCap(request.headers))
    return new Response(null, { status: 413 });
  const body =
    request.body === null
      ? new ArrayBuffer(0)
      : await readUpToCap(request.body as ReadableStream<Uint8Array>);
  if (body === 413) return new Response(null, { status: 413 });
  const signature = request.headers.get('X-Hub-Signature-256');
  if (!(await verifySignature(env.ROADMAP_WEBHOOK_SECRET, body, signature)))
    return new Response(null, { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return new Response(null, { status: 400 });
  }
  const name = request.headers.get('X-GitHub-Event') ?? '';
  const verdict = classifyEvent(name, payload, {
    id: env.ROADMAP_BOARD_ID,
    repo: env.ROADMAP_REPO,
  });
  if (verdict !== 'read') return new Response(null, { status: 204 });
  ctx.waitUntil(roadmap(env).changed(eventWitness(name, payload)));
  return new Response(null, { status: 202 });
}

/** The three roadmap paths, once the gate has let the request through. */
export async function api(request: Request, env: SiteEnv): Promise<Response> {
  const { hostname, pathname } = new URL(request.url);
  const health = pathname === ROADMAP_PATHS.health;
  // Never hinted at on the public host, whatever the method (#846).
  if (health && !servesPrivate(hostname))
    return new Response(null, { status: 404 });
  // Read-only, as the API spec says (#588): any other method is refused.
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (pathname === ROADMAP_PATHS.live) return roadmap(env).fetch(request);
  if (health) return noStore(await roadmap(env).health());
  const snapshot = await roadmap(env).snapshot();
  if (snapshot !== null) return noStore(snapshot);
  return noStore({ error: UNREADABLE }, 503);
}
