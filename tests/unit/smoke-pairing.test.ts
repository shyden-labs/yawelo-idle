import { describe, expect, it } from 'vitest';
import { smokePairing } from '../../scripts/smoke-pairing';
import type { Send } from '../../scripts/smoke-saves';

/**
 * Pairing a second device by its 6-digit code, checked after each DEV deploy
 * (#1529, for #170): device A asks for a code holding its save key, a wrong
 * code is refused, device B claims the right one and gets A's player and
 * save key, and the code cannot be claimed again. Here the Worker is a list
 * of answers, one per request, so each step's wrong answer can be named.
 */
const KEY = Uint8Array.from({ length: 32 }, (_, index) => index * 5);
/** KEY as unpadded base64url, as the Worker takes and gives it. */
const KEY_TEXT = Buffer.from(KEY).toString('base64url');
const PLAYER = 'player-smoke';
const TOKEN_A = 'device-a-token';
const TOKEN_B = 'device-b-token';
const CODE = '049999';
/** CODE plus one: a code no device asked for. */
const WRONG = '050000';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const refused = () => json(401, { error: 'unauthorised' });

/** What the deployed Worker answers to each step when pairing works. */
const working = (): Response[] => [
  json(201, { playerId: PLAYER, token: TOKEN_A }),
  json(201, { code: CODE, expiresAt: 1_700_000_600_000 }),
  refused(),
  json(201, { playerId: PLAYER, token: TOKEN_B, saveKey: KEY_TEXT }),
  refused(),
];

interface Sent {
  readonly path: string;
  readonly method: string;
  readonly auth: string | null;
  readonly body: string;
}

/** A Worker that gives `answers` in order and keeps what it was sent. */
function worker(answers: Response[]): { send: Send; sent: Sent[] } {
  const sent: Sent[] = [];
  const send: Send = async (path, init) => {
    const request = new Request(`https://sync.test${path}`, init);
    sent.push({
      path,
      method: request.method,
      auth: request.headers.get('authorization'),
      body: await request.text(),
    });
    const answer = answers[sent.length - 1];
    if (answer === undefined)
      throw new Error('the smoke sent one more request');
    return answer;
  };
  return { send, sent };
}

/** The working answers with the one at `step` replaced. */
const withAnswer = (step: number, answer: Response): Response[] => {
  const answers = working();
  answers[step] = answer;
  return answers;
};

describe('pairing by code: the DEV smoke (#1529)', () => {
  it('finds nothing wrong when every step answers as pairing should', async () => {
    const { send } = worker(working());
    expect(await smokePairing(send, () => KEY)).toBeUndefined();
  });

  it('registers device A, asks for a code with its save key, claims a wrong code, the right one, then the right one again', async () => {
    const { send, sent } = worker(working());
    await smokePairing(send, () => KEY);
    expect(sent).toEqual([
      { path: '/v1/devices', method: 'POST', auth: null, body: '{}' },
      {
        path: '/v1/pairings/code',
        method: 'POST',
        auth: `Bearer ${TOKEN_A}`,
        body: JSON.stringify({ saveKey: KEY_TEXT }),
      },
      {
        path: '/v1/pairings/code/claim',
        method: 'POST',
        auth: null,
        body: JSON.stringify({ code: WRONG }),
      },
      {
        path: '/v1/pairings/code/claim',
        method: 'POST',
        auth: null,
        body: JSON.stringify({ code: CODE }),
      },
      {
        path: '/v1/pairings/code/claim',
        method: 'POST',
        auth: null,
        body: JSON.stringify({ code: CODE }),
      },
    ]);
  });

  it('wraps the wrong code round from 999999 to 000000', async () => {
    const answers = working();
    answers[1] = json(201, { code: '999999', expiresAt: 1 });
    const { send, sent } = worker(answers);
    await smokePairing(send, () => KEY);
    expect(sent[2]?.body).toBe(JSON.stringify({ code: '000000' }));
  });

  it.each([
    {
      wrong: 'registration refused',
      step: 0,
      answer: json(503, { error: 'down' }),
      named:
        'registering device A: answered 503 {"error":"down"}, expected 201 with a player and a token',
    },
    {
      wrong: 'registration without a token',
      step: 0,
      answer: json(201, { playerId: PLAYER }),
      named: `registering device A: answered 201 {"playerId":"${PLAYER}"}, expected 201 with a player and a token`,
    },
    {
      wrong: 'registration without a player',
      step: 0,
      answer: json(201, { token: TOKEN_A }),
      named: `registering device A: answered 201 {"token":"${TOKEN_A}"}, expected 201 with a player and a token`,
    },
    {
      wrong: 'the code refused',
      step: 1,
      answer: json(429, { error: 'too_many_requests' }),
      named:
        'asking for a code: answered 429 {"error":"too_many_requests"}, expected 201 with a 6-digit code',
    },
    {
      wrong: 'a code of five digits',
      step: 1,
      answer: json(201, { code: '12345', expiresAt: 1 }),
      named:
        'asking for a code: answered 201 {"code":"12345","expiresAt":1}, expected 201 with a 6-digit code',
    },
    {
      wrong: 'a wrong code accepted',
      step: 2,
      answer: json(201, {
        playerId: PLAYER,
        token: TOKEN_B,
        saveKey: KEY_TEXT,
      }),
      named: `claiming a wrong code: answered 201 {"playerId":"${PLAYER}","token":"${TOKEN_B}","saveKey":"${KEY_TEXT}"}, expected 401 {"error":"unauthorised"}`,
    },
    {
      wrong: 'the right code refused',
      step: 3,
      answer: refused(),
      named: `claiming the code: answered 401 {"error":"unauthorised"}, expected 201 with player ${PLAYER}, a new token and the save key`,
    },
    {
      wrong: 'the claim naming another player',
      step: 3,
      answer: json(201, {
        playerId: 'other',
        token: TOKEN_B,
        saveKey: KEY_TEXT,
      }),
      named: `claiming the code: answered 201 {"playerId":"other","token":"${TOKEN_B}","saveKey":"${KEY_TEXT}"}, expected 201 with player ${PLAYER}, a new token and the save key`,
    },
    {
      wrong: 'the claim giving another save key',
      step: 3,
      answer: json(201, {
        playerId: PLAYER,
        token: TOKEN_B,
        saveKey: 'A'.repeat(43),
      }),
      named: `claiming the code: answered 201 {"playerId":"${PLAYER}","token":"${TOKEN_B}","saveKey":"${'A'.repeat(43)}"}, expected 201 with player ${PLAYER}, a new token and the save key`,
    },
    {
      wrong: 'the claim giving device A’s token',
      step: 3,
      answer: json(201, {
        playerId: PLAYER,
        token: TOKEN_A,
        saveKey: KEY_TEXT,
      }),
      named: `claiming the code: answered 201 {"playerId":"${PLAYER}","token":"${TOKEN_A}","saveKey":"${KEY_TEXT}"}, expected 201 with player ${PLAYER}, a new token and the save key`,
    },
    {
      wrong: 'the claim without a token',
      step: 3,
      answer: json(201, { playerId: PLAYER, saveKey: KEY_TEXT }),
      named: `claiming the code: answered 201 {"playerId":"${PLAYER}","saveKey":"${KEY_TEXT}"}, expected 201 with player ${PLAYER}, a new token and the save key`,
    },
    {
      wrong: 'the code claimed twice',
      step: 4,
      answer: json(201, {
        playerId: PLAYER,
        token: 'third',
        saveKey: KEY_TEXT,
      }),
      named: `claiming the code again: answered 201 {"playerId":"${PLAYER}","token":"third","saveKey":"${KEY_TEXT}"}, expected 401 {"error":"unauthorised"}`,
    },
  ])('names $wrong and stops there', async ({ step, answer, named }) => {
    const { send, sent } = worker(withAnswer(step, answer));
    expect([await smokePairing(send, () => KEY), sent.length]).toEqual([
      named,
      step + 1,
    ]);
  });

  it('names a body that is not JSON, as the Worker sent it', async () => {
    const { send } = worker(
      withAnswer(0, new Response('<html>busy</html>', { status: 201 })),
    );
    expect(await smokePairing(send, () => KEY)).toBe(
      'registering device A: answered 201 <html>busy</html>, expected 201 with a player and a token',
    );
  });

  it('puts the problem on one line, whatever line breaks the Worker sent', async () => {
    const { send } = worker(
      withAnswer(0, new Response('down\r\nfor now', { status: 503 })),
    );
    expect(await smokePairing(send, () => KEY)).toBe(
      'registering device A: answered 503 down  for now, expected 201 with a player and a token',
    );
  });
});
