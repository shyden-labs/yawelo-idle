import { createServer, type Server } from 'node:http';

export interface ReviewOptions {
  /** The folder holding one `<course>.json` per course. */
  readonly dir: string;
  readonly host?: string;
  /** 0 picks a free port. */
  readonly port: number;
}

/** A stand-in that answers every request wrongly, so each test is seen red. */
export function startReview(_options: ReviewOptions): Promise<Server> {
  const server = createServer((_request, response) => {
    response.writeHead(500).end('SECRET');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.2', () => {
      server.unref();
      resolve(server);
    });
  });
}
