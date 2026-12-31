import { request as httpRequest } from 'node:http';

/**
 * A request sent on a connection of its own, closed after its answer and
 * never handed to another request (#1352). The Worker refuses an over-size
 * body before reading it; local workerd may then drop that connection
 * without saying so, and a pooled connection would carry the next
 * request into `write EPIPE` (measured on CI, draft #1353). Sent here, the
 * dropped connection is never reused. The upload may be cut short once
 * the answer is in, so only an error before the answer fails the request.
 */
export function onOwnConnection(
  url: URL,
  init: {
    readonly method: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: Uint8Array;
  },
): Promise<{ readonly status: number; readonly body: string }> {
  return new Promise((resolve, reject) => {
    let answered = false;
    const sent = httpRequest(
      url.href,
      {
        method: init.method,
        agent: false,
        headers: {
          ...init.headers,
          connection: 'close',
          'content-length': String(init.body.length),
        },
      },
      (response) => {
        answered = true;
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    sent.on('error', (error) => {
      if (!answered) reject(error);
    });
    sent.end(init.body);
  });
}
