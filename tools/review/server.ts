/**
 * The review tool's server (#107; spec §5.4): `npm run review` opens the
 * course files for the owner, on this computer alone.
 *
 *   npm run review [-- <port>]
 */
import { readdirSync, readFileSync, renameSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { respond } from './page.ts';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8794;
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
  throw new Error(`not written: ${path} ${text} ${replace.name}`);
}

/** The names of the courses in `dir`, read at each request so a new one shows. */
const coursesIn = (dir: string): readonly string[] =>
  readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();

/** Starts the tool, and resolves once it listens. */
export async function startReview({
  dir,
  host = HOST,
  port,
}: ReviewOptions): Promise<Server> {
  if (host !== HOST)
    throw new Error(`the review tool listens only on ${HOST}, not ${host}`);
  const server = createServer((request, response) => {
    if (request.method !== 'GET') {
      response.writeHead(405, { allow: 'GET' }).end();
      return;
    }
    const { status, type, body } = respond(request.url ?? '', {
      names: coursesIn(dir),
      read: (name) => readFileSync(join(dir, `${name}.json`), 'utf8'),
    });
    response
      .writeHead(status, {
        'content-type': type,
        'content-security-policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        'cache-control': 'no-store',
      })
      .end(body);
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
