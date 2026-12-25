/**
 * The review tool's server (#107; spec §5.4): `npm run review` opens the
 * course files for the owner, on this computer alone.
 *
 *   npm run review [-- <port>]
 */
import {
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { CONTENT_KINDS } from '@yawelo-idle/content';
import { decide, type Decision } from './decide.ts';
import { decisionReturn, respond, type Refusal } from './page.ts';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8794;
/** Far above any item, and small enough to hold. */
const MAX_BODY = 1024 * 1024;
const KEYS = readFileSync(join(import.meta.dirname, 'keys.js'), 'utf8');
const COURSES = join(import.meta.dirname, '../../packages/content/courses');

export interface ReviewOptions {
  /** The folder holding one `<course>.json` per course. */
  readonly dir: string;
  readonly host?: string;
  /** 0 picks a free port. */
  readonly port: number;
}

/** Replaces a file whole, so a crash leaves the old one or the new one. */
export function saveFile(
  path: string,
  text: string,
  replace: (from: string, to: string) => void = renameSync,
): void {
  const beside = `${path}.${String(process.pid)}.tmp`;
  try {
    writeFileSync(beside, text);
    replace(beside, path);
  } catch (error) {
    rmSync(beside, { force: true });
    throw error;
  }
}

/** The names of the courses in `dir`, read at each request so a new one shows. */
const coursesIn = (dir: string): readonly string[] =>
  readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();

interface Answer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

const plain = (status: number, body: string): Answer => ({
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8' },
  body,
});

/** A request's body, or undefined once it passes the limit. */
const bodyOf = async (
  request: IncomingMessage,
): Promise<string | undefined> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    // Read to the end, kept no longer: an answer sent mid-body may be lost.
    if (size <= MAX_BODY) chunks.push(chunk);
  }
  return size > MAX_BODY ? undefined : Buffer.concat(chunks).toString('utf8');
};

const decisionIn = (form: URLSearchParams): Decision | undefined => {
  const kind = CONTENT_KINDS.find((known) => known === form.get('kind'));
  if (kind === undefined) return undefined;
  const target = {
    kind,
    id: form.get('id') ?? '',
    version: form.get('version') ?? '',
  };
  switch (form.get('action')) {
    case 'approve':
      return { ...target, action: 'approve' };
    case 'reject':
      return { ...target, action: 'reject', reason: form.get('reason') ?? '' };
    case 'edit':
      return { ...target, action: 'edit', item: form.get('item') ?? '' };
    default:
      return undefined;
  }
};

/** Makes one decision on a course's file; what went wrong, if anything did. */
const decideOn = async (
  path: string,
  decision: Decision,
): Promise<Refusal | undefined> => {
  const at = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const made = await decide(readFileSync(path, 'utf8'), decision, at);
  if (made.ok) {
    saveFile(path, made.text);
    return undefined;
  }
  const { status, message } = made;
  return decision.action === 'edit'
    ? { status, message, item: decision.item }
    : { status, message };
};

/** Starts the tool, and resolves once it listens. */
export async function startReview({
  dir,
  host = HOST,
  port,
}: ReviewOptions): Promise<Server> {
  if (host !== HOST)
    throw new Error(`the review tool listens only on ${HOST}, not ${host}`);
  // One decision at a time: each reads the file the one before it wrote.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work);
    last = mine.catch(() => undefined);
    return mine;
  };
  const answer = (url: string, refusal?: Refusal): Answer => {
    const { status, type, body } = respond(
      url,
      {
        names: coursesIn(dir),
        read: (name) => readFileSync(join(dir, `${name}.json`), 'utf8'),
      },
      refusal,
    );
    return { status, headers: { 'content-type': type }, body };
  };

  /** Answers a decision: back to its page, or that page saying why not. */
  const decided = async (
    request: IncomingMessage,
    url: string,
  ): Promise<Answer> => {
    const form = await bodyOf(request);
    // Not the Host header: another site's name can be pointed here.
    const { port: own } = server.address() as AddressInfo;
    if (request.headers.origin !== `http://${HOST}:${String(own)}`)
      return plain(403, 'Decisions are made on the review tool itself.');
    if (form === undefined) return plain(413, 'The decision is too long.');
    const path = url.split('?', 1)[0];
    const name = coursesIn(dir).find(
      (known) => path === `/course/${encodeURIComponent(known)}`,
    );
    if (name === undefined) return plain(404, 'There is no such course.');
    const decision = decisionIn(new URLSearchParams(form));
    if (decision === undefined) return plain(400, 'There is no such decision.');
    const refusal = await inTurn(() =>
      decideOn(join(dir, `${name}.json`), decision),
    );
    return refusal === undefined
      ? {
          status: 303,
          headers: {
            location: decisionReturn(
              name,
              new URLSearchParams(url.split('?')[1] ?? ''),
            ),
          },
          body: '',
        }
      : answer(url, refusal);
  };

  const handle = async (request: IncomingMessage): Promise<Answer> => {
    const url = request.url ?? '';
    if (request.method === 'POST') return decided(request, url);
    if (request.method !== 'GET')
      return { status: 405, headers: { allow: 'GET, POST' }, body: '' };
    return url === '/keys.js'
      ? {
          status: 200,
          headers: { 'content-type': 'text/javascript; charset=utf-8' },
          body: KEYS,
        }
      : answer(url);
  };

  const server = createServer((request, response) => {
    handle(request)
      // A file that cannot be read or written: said, and the tool runs on.
      .catch((error: unknown) => plain(500, String(error)))
      .then(({ status, headers, body }) => {
        response
          .writeHead(status, {
            ...headers,
            'content-security-policy':
              "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
            'cache-control': 'no-store',
          })
          .end(body);
      })
      .catch((error: unknown) => {
        response.destroy(error instanceof Error ? error : undefined);
      });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  return server;
}

if (import.meta.main) {
  const server = await startReview({
    dir: COURSES,
    port: Number(process.argv[2] ?? DEFAULT_PORT),
  });
  const { port } = server.address() as AddressInfo;
  console.log(`Review tool: http://${HOST}:${String(port)}/`);
}
