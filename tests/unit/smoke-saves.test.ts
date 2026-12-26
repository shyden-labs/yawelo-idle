import { describe, expect, it } from 'vitest';
import { smokeSaves, type Send } from '../../scripts/smoke-saves';

/**
 * The cloud save's smoke test after each DEV deploy (#166 DoD): a new device
 * stores a save, reads it back, stores the next version and is refused a
 * stale one, against the sync Worker just deployed. Here the Worker is a
 * list of answers, one per request, so each step's wrong answer can be named.
 */
const BYTES = Uint8Array.from({ length: 32 }, (_, index) => index * 7);
const TOKEN = 'smoke-device-token';

const json = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

/** What the deployed Worker answers to each step when the save works. */
const working = (): Response[] => [
  json(201, { playerId: 'player-smoke', token: TOKEN }),
  json(201, { version: 1 }, { etag: '"1"' }),
  new Response(BYTES, {
    status: 200,
    headers: { 'content-type': 'application/octet-stream', etag: '"1"' },
  }),
  json(200, { version: 2 }, { etag: '"2"' }),
  json(409, { error: 'version_conflict', version: 2 }),
  json(200, {
    versions: [
      { version: 2, createdAt: 2, bytes: 32 },
      { version: 1, createdAt: 1, bytes: 32 },
    ],
  }),
];

interface Sent {
  readonly path: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: Uint8Array | null;
}

/** A Worker that gives `answers` in order and keeps what it was sent. */
function worker(answers: Response[]): { send: Send; sent: Sent[] } {
  const sent: Sent[] = [];
  const send: Send = async (path, init) => {
    const request = new Request(`https://sync.test${path}`, init);
    sent.push({
      path,
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body:
        request.body === null
          ? null
          : new Uint8Array(await request.arrayBuffer()),
    });
    const answer = answers[sent.length - 1];
    if (answer === undefined)
      throw new Error('the smoke sent one more request');
    return answer;
  };
  return { send, sent };
}

describe('the cloud save’s DEV smoke (#166)', () => {
  it('finds nothing wrong when every step answers as the save should', async () => {
    const { send } = worker(working());
    expect(await smokeSaves(send, () => BYTES)).toBeUndefined();
  });

  it('registers, stores, reads, stores again, writes stale and lists, sending the device token and the version', async () => {
    const { send, sent } = worker(working());
    await smokeSaves(send, () => BYTES);
    const auth = { authorization: `Bearer ${TOKEN}` };
    expect(
      sent.map(({ path, method, headers, body }) => ({
        path,
        method,
        auth: headers.authorization,
        ifMatch: headers['if-match'],
        ifNoneMatch: headers['if-none-match'],
        body: body === null ? null : [...body],
      })),
    ).toEqual([
      {
        path: '/v1/devices',
        method: 'POST',
        auth: undefined,
        ifMatch: undefined,
        ifNoneMatch: undefined,
        body: [...new TextEncoder().encode('{}')],
      },
      {
        path: '/v1/saves?course=en-id',
        method: 'PUT',
        auth: auth.authorization,
        ifMatch: undefined,
        ifNoneMatch: '*',
        body: [...BYTES],
      },
      {
        path: '/v1/saves?course=en-id',
        method: 'GET',
        auth: auth.authorization,
        ifMatch: undefined,
        ifNoneMatch: undefined,
        body: null,
      },
      {
        path: '/v1/saves?course=en-id',
        method: 'PUT',
        auth: auth.authorization,
        ifMatch: '"1"',
        ifNoneMatch: undefined,
        body: [...BYTES],
      },
      {
        path: '/v1/saves?course=en-id',
        method: 'PUT',
        auth: auth.authorization,
        ifMatch: '"1"',
        ifNoneMatch: undefined,
        body: [...BYTES],
      },
      {
        path: '/v1/saves/versions?course=en-id',
        method: 'GET',
        auth: auth.authorization,
        ifMatch: undefined,
        ifNoneMatch: undefined,
        body: null,
      },
    ]);
  });

  it.each([
    [0, 'registering a device', json(429, { error: 'too_many_requests' })],
    [0, 'registering a device', json(201, { playerId: 'p' })],
    [1, 'storing version 1', json(500, { error: 'unavailable' })],
    [1, 'storing version 1', json(201, { version: 2 }, { etag: '"2"' })],
    [2, 'reading version 1', json(404, { error: 'not_found' })],
    [
      2,
      'reading version 1',
      new Response(new Uint8Array(32), {
        status: 200,
        headers: { etag: '"1"' },
      }),
    ],
    [
      2,
      'reading version 1',
      new Response(BYTES, { status: 200, headers: { etag: '"2"' } }),
    ],
    [
      3,
      'storing version 2',
      json(409, { error: 'version_conflict', version: 1 }),
    ],
    [
      4,
      'writing on a stale version',
      json(200, { version: 3 }, { etag: '"3"' }),
    ],
    [
      4,
      'writing on a stale version',
      json(409, { error: 'version_conflict', version: 1 }),
    ],
    [5, 'listing the versions', json(200, { versions: [] })],
    [5, 'listing the versions', json(401, { error: 'unauthorised' })],
  ])(
    'names step %i, %s, when it answers wrongly, and goes no further',
    async (step, label, wrong) => {
      const answers = working();
      answers[step] = wrong;
      const { send, sent } = worker(answers);
      const problem = await smokeSaves(send, () => BYTES);
      expect([problem?.startsWith(`${label}: `), sent.length]).toEqual([
        true,
        step + 1,
      ]);
    },
  );

  it('names the status and body a wrong answer came with', async () => {
    const answers = working();
    answers[3] = json(503, { error: 'unavailable' });
    const { send } = worker(answers);
    expect(await smokeSaves(send, () => BYTES)).toBe(
      'storing version 2: answered 503 {"error":"unavailable"}, expected 200 {"version":2} with ETag "2"',
    );
  });
});
