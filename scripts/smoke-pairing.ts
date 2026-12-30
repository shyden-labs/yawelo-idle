/**
 * Pairing a second device by its 6-digit code, the smoke test after a DEV
 * deploy (#1529, for #170): against the sync Worker just deployed, device A
 * registers and asks for a code holding its save key; a code nobody asked for
 * is refused; device B claims the right code and gets A's player, a token of
 * its own and A's save key; the same code cannot be claimed again. It stops at
 * the first step that answers wrongly and names it, with what came back;
 * nothing is tried twice (operator rule, 2026-10-02).
 *
 *     DEV_SYNC_URL=… DEV_DOOR_SECRET=… node scripts/smoke-pairing.ts
 *
 * It calls the Worker's own address with the door secret, as smoke-saves
 * does. Each run leaves one test player with two devices in DEV's D1 and
 * makes three of the five claims a network may make in 10 minutes
 * (CODE_CLAIM_LIMIT).
 */
import { doorSend, required, type Send } from './smoke-saves.ts';

const CODE = /^\d{6}$/;
const REFUSED = JSON.stringify({ error: 'unauthorised' });

/** A POST of `body` as JSON, with device A's token when one is given. */
const post = (send: Send, path: string, body: unknown, token?: string) =>
  send(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

/** An answer's status and text, and its JSON object when it is one. */
async function read(
  response: Response,
): Promise<{ status: number; text: string; body: Record<string, unknown> }> {
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return {
    status: response.status,
    text,
    body:
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)
        : {},
  };
}

const said = (
  label: string,
  answer: { status: number; text: string },
  expected: string,
) =>
  `${label}: answered ${String(answer.status)} ${answer.text}, expected ${expected}`;

/** The 6-digit code one above `code`, wrapping 999999 round to 000000: one nobody asked for. */
const nextCode = (code: string) =>
  String((Number(code) + 1) % 10 ** 6).padStart(6, '0');

/**
 * The first step that answered wrongly, named, or undefined when none did.
 * What an answer came with is the Worker's text, so the problem is put on
 * one line (OWASP's log injection; SonarCloud S5145), as smoke-saves does.
 */
export async function smokePairing(
  send: Send,
  random: (length: number) => Uint8Array,
): Promise<string | undefined> {
  const problem = await firstProblem(send, random);
  return problem?.replaceAll(/[\r\n]/g, ' ');
}

async function firstProblem(
  send: Send,
  random: (length: number) => Uint8Array,
): Promise<string | undefined> {
  const registered = await read(await post(send, '/v1/devices', {}));
  const { playerId, token } = registered.body;
  if (
    registered.status !== 201 ||
    typeof playerId !== 'string' ||
    typeof token !== 'string'
  )
    return said(
      'registering device A',
      registered,
      '201 with a player and a token',
    );

  const saveKey = Buffer.from(random(32)).toString('base64url');
  const asked = await read(
    await post(send, '/v1/pairings/code', { saveKey }, token),
  );
  const { code } = asked.body;
  if (asked.status !== 201 || typeof code !== 'string' || !CODE.test(code))
    return said('asking for a code', asked, '201 with a 6-digit code');

  const claim = (claimed: string) =>
    post(send, '/v1/pairings/code/claim', { code: claimed });
  const refusal = `401 ${REFUSED}`;

  const wrong = await read(await claim(nextCode(code)));
  if (wrong.status !== 401 || wrong.text !== REFUSED)
    return said('claiming a wrong code', wrong, refusal);

  const claimed = await read(await claim(code));
  const b = claimed.body;
  if (
    claimed.status !== 201 ||
    b.playerId !== playerId ||
    typeof b.token !== 'string' ||
    b.token === token ||
    b.saveKey !== saveKey
  )
    return said(
      'claiming the code',
      claimed,
      `201 with player ${playerId}, a new token and the save key`,
    );

  const again = await read(await claim(code));
  if (again.status !== 401 || again.text !== REFUSED)
    return said('claiming the code again', again, refusal);
  return undefined;
}

if (import.meta.main) {
  const problem = await smokePairing(
    doorSend(required('DEV_SYNC_URL'), required('DEV_DOOR_SECRET'), fetch),
    (length) => crypto.getRandomValues(new Uint8Array(length)),
  );
  if (problem !== undefined) {
    console.error(`✗ ${problem}`);
    process.exit(1);
  }
  console.log(
    '✓ pairing by code works on dev: a code asked for, a wrong code refused, the right one claimed for the same player and save key, and refused a second time',
  );
}
