import { describe, expect, it } from 'vitest';
import { DOOR_SECRET_HEADER } from '../../apps/door/worker/doors';
import { doorSend, smokeSaves, type Send } from '../../scripts/smoke-saves';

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

/** A read of the current save, accepted. */
const readAccepted = () =>
  new Response(BYTES, {
    status: 200,
    headers: { 'content-type': 'application/octet-stream', etag: '"2"' },
  });

/** A read refused by the device's limit (#164 AC2), with its wait. */
const readRefused = (retryAfter: string | undefined = '42') =>
  json(
    429,
    { error: 'too_many_requests' },
    retryAfter === undefined ? {} : { 'retry-after': retryAfter },
  );

/** The steps before the burst of reads. */
const STEPS = 6;

/**
 * The burst as the Worker answers it: the device read once already, so 9
 * more are accepted (10 a minute) and the next is refused.
 */
const burst = (): Response[] => [
  ...Array.from({ length: 9 }, readAccepted),
  readRefused(),
];

/** What the deployed Worker answers to each step when the save works. */
const working = (): Response[] => [...steps(), ...burst()];

/** The answers to the steps before the burst. */
const steps = (): Response[] => [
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
      sent.slice(0, STEPS).map(({ path, method, headers, body }) => ({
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

  it('then reads the save in a burst, with the device token, until the device is refused (#164 AC2)', async () => {
    const { send, sent } = worker(working());
    await smokeSaves(send, () => BYTES);
    const reads = sent.slice(STEPS);
    expect([
      reads.length,
      reads.every(
        ({ path, method, headers }) =>
          path === '/v1/saves?course=en-id' &&
          method === 'GET' &&
          headers.authorization === `Bearer ${TOKEN}`,
      ),
    ]).toEqual([10, true]);
  });

  it('names the burst when 20 reads in a row are all accepted', async () => {
    const { send, sent } = worker([
      ...steps(),
      ...Array.from({ length: 20 }, readAccepted),
    ]);
    const problem = await smokeSaves(send, () => BYTES);
    expect([problem, sent.length]).toEqual([
      'reading in a burst: 20 reads in a row were accepted, expected one answered 429 (the device limit, 10 a minute)',
      STEPS + 20,
    ]);
  });

  it('names a read in the burst that answers neither 200 nor 429, and goes no further', async () => {
    const answers = working();
    answers[STEPS + 2] = json(500, { error: 'unavailable' });
    const { send, sent } = worker(answers);
    const problem = await smokeSaves(send, () => BYTES);
    expect([problem, sent.length]).toEqual([
      'reading in a burst: read 3 answered 500 {"error":"unavailable"}, expected 200 or 429',
      STEPS + 3,
    ]);
  });

  it.each([undefined, '0', '61', 'soon', '1.5'])(
    'names a refusal whose Retry-After is %s, not whole seconds from 1 to 60',
    async (retryAfter) => {
      const answers = [...steps(), readRefused(retryAfter)];
      const { send } = worker(answers);
      expect(await smokeSaves(send, () => BYTES)).toBe(
        `reading in a burst: read 1 answered 429 with Retry-After ${String(retryAfter ?? null)}, expected whole seconds from 1 to 60`,
      );
    },
  );

  it.each(['1', '60'])(
    'accepts a refusal whose Retry-After is %s',
    async (retryAfter) => {
      const { send } = worker([...steps(), readRefused(retryAfter)]);
      expect(await smokeSaves(send, () => BYTES)).toBeUndefined();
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

  it('puts what an answer came with on one line, so nothing it says starts a log line of its own (SonarCloud S5145)', async () => {
    const answers = working();
    answers[3] = new Response('broken\r\n✓ the cloud save works on dev', {
      status: 502,
    });
    const { send } = worker(answers);
    expect(await smokeSaves(send, () => BYTES)).toBe(
      'storing version 2: answered 502 broken  ✓ the cloud save works on dev, expected 200 {"version":2} with ETag "2"',
    );
  });
});

describe('doorSend (#166)', () => {
  it('sends each request to the Worker’s own address with the door secret, keeping its own headers', async () => {
    const seen: { url: string; door: string | null; auth: string | null }[] =
      [];
    const send = doorSend(
      'https://sync.test',
      'the-door-secret',
      (input, init) => {
        const request = new Request(input, init);
        seen.push({
          url: request.url,
          door: request.headers.get(DOOR_SECRET_HEADER),
          auth: request.headers.get('authorization'),
        });
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    );
    const answer = await send('/v1/saves?course=en-id', {
      method: 'GET',
      headers: { authorization: 'Bearer t' },
    });
    expect([answer.status, seen]).toEqual([
      204,
      [
        {
          url: 'https://sync.test/v1/saves?course=en-id',
          door: 'the-door-secret',
          auth: 'Bearer t',
        },
      ],
    ]);
  });
});
