/**
 * The cloud save's smoke test after a DEV deploy (#166): against the sync
 * Worker just deployed, a new device stores a save, reads it back byte for
 * byte, stores the next version and is refused a write on the old one, then
 * lists both versions. It stops at the first step that answers wrongly and
 * names it, with what came back; nothing is tried twice (operator rule,
 * 2026-10-02).
 *
 *     DEV_SYNC_URL=… DEV_DOOR_SECRET=… node scripts/smoke-saves.ts
 *
 * It calls the Worker's own address with the door secret, standing in for
 * the door as verify-dev does (#1078, #784 AC1b). Each run leaves one test
 * player with its save in DEV's D1. Last, the device reads its save in a
 * burst until its limit refuses one (#164 AC2).
 */
import { DOOR_SECRET_HEADER } from '../apps/door/worker/doors.ts';

/** Sends one request to the deployed sync Worker: a path with its query. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

const SAVE = '/v1/saves?course=en-id';
const VERSIONS = '/v1/saves/versions?course=en-id';

/** A wrong JSON answer, or undefined: its status, its body exactly, and its ETag when one is named. */
async function jsonProblem(
  label: string,
  response: Response,
  expected: { status: number; body: unknown; etag?: string },
): Promise<string | undefined> {
  const text = await response.text();
  const wanted = JSON.stringify(expected.body);
  if (
    response.status === expected.status &&
    text === wanted &&
    (expected.etag === undefined ||
      response.headers.get('etag') === expected.etag)
  )
    return undefined;
  const tag = expected.etag === undefined ? '' : ` with ETag ${expected.etag}`;
  return `${label}: answered ${String(response.status)} ${text}, expected ${String(expected.status)} ${wanted}${tag}`;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, index) => byte === b[index]);

/**
 * The first step that answered wrongly, named, or undefined when none did.
 * What an answer came with is the Worker's text, so the problem is put on
 * one line: no line break in it can start a log line of its own (OWASP's
 * log injection; SonarCloud S5145).
 */
export async function smokeSaves(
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
  const registered = await send('/v1/devices', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  const registration = await registered.text();
  if (registered.status !== 201)
    return `registering a device: answered ${String(registered.status)} ${registration}, expected 201 with a token`;
  const { token } = JSON.parse(registration) as { token?: unknown };
  if (typeof token !== 'string')
    return `registering a device: answered ${String(registered.status)} ${registration}, expected 201 with a token`;
  const authorization = `Bearer ${token}`;
  const bytes = random(32);
  const put = (precondition: Record<string, string>) =>
    send(SAVE, {
      method: 'PUT',
      headers: {
        authorization,
        'content-type': 'application/octet-stream',
        ...precondition,
      },
      body: bytes,
    });

  const first = await jsonProblem(
    'storing version 1',
    await put({ 'if-none-match': '*' }),
    {
      status: 201,
      body: { version: 1 },
      etag: '"1"',
    },
  );
  if (first !== undefined) return first;

  const read = await send(SAVE, { method: 'GET', headers: { authorization } });
  const stored = new Uint8Array(await read.arrayBuffer());
  const readTag = read.headers.get('etag');
  if (read.status !== 200 || readTag !== '"1"' || !sameBytes(stored, bytes))
    return `reading version 1: answered ${String(read.status)} with ETag ${String(readTag)} and ${String(stored.length)} bytes, expected 200 with ETag "1" and the ${String(bytes.length)} bytes stored`;

  const second = await jsonProblem(
    'storing version 2',
    await put({ 'if-match': '"1"' }),
    {
      status: 200,
      body: { version: 2 },
      etag: '"2"',
    },
  );
  if (second !== undefined) return second;

  const stale = await jsonProblem(
    'writing on a stale version',
    await put({ 'if-match': '"1"' }),
    { status: 409, body: { error: 'version_conflict', version: 2 } },
  );
  if (stale !== undefined) return stale;

  const listed = await send(VERSIONS, {
    method: 'GET',
    headers: { authorization },
  });
  const list = await listed.text();
  const expected = `expected 200 listing versions 2 and 1 of ${String(bytes.length)} bytes`;
  if (listed.status !== 200)
    return `listing the versions: answered ${String(listed.status)} ${list}, ${expected}`;
  const { versions } = JSON.parse(list) as {
    versions: { version: unknown; bytes: unknown }[];
  };
  const kept = versions.map(({ version, bytes: size }) => [version, size]);
  if (
    JSON.stringify(kept) !==
    JSON.stringify([
      [2, bytes.length],
      [1, bytes.length],
    ])
  )
    return `listing the versions: answered ${String(listed.status)} ${list}, ${expected}`;
  return burstProblem(send, authorization);
}

/** Reads in a burst at most this many: twice the device limit, so a window rolling over mid-burst still leaves one refused. */
const BURST = 20;

const WAIT = /^[1-9]\d*$/;

/**
 * The device limit (#164 AC2, 10 a minute per device on each save route),
 * live: the device reads its save in a burst until one is refused with 429
 * and a Retry-After of 1 to 60 s. The network limit is 60 a minute, so only
 * the device's can refuse a read this early.
 */
async function burstProblem(
  send: Send,
  authorization: string,
): Promise<string | undefined> {
  for (let read = 1; read <= BURST; read += 1) {
    const answer = await send(SAVE, {
      method: 'GET',
      headers: { authorization },
    });
    if (answer.status === 429) {
      const wait = answer.headers.get('retry-after');
      return wait !== null && WAIT.test(wait) && Number(wait) <= 60
        ? undefined
        : `reading in a burst: read ${String(read)} answered 429 with Retry-After ${String(wait)}, expected whole seconds from 1 to 60`;
    }
    if (answer.status !== 200)
      return `reading in a burst: read ${String(read)} answered ${String(answer.status)} ${await answer.text()}, expected 200 or 429`;
    await answer.arrayBuffer();
  }
  return `reading in a burst: ${String(BURST)} reads in a row were accepted, expected one answered 429 (the device limit, 10 a minute)`;
}

/** A Send that reaches the Worker at `base` as its door would: with the door secret. */
export function doorSend(
  base: string,
  secret: string,
  fetchFrom: typeof fetch,
): Send {
  return (path, init) => {
    const headers = new Headers(init.headers);
    headers.set(DOOR_SECRET_HEADER, secret);
    return fetchFrom(`${base}${path}`, { ...init, headers });
  };
}

export function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '')
    throw new Error(`${name} is not set`);
  return value;
}

if (import.meta.main) {
  const problem = await smokeSaves(
    doorSend(required('DEV_SYNC_URL'), required('DEV_DOOR_SECRET'), fetch),
    (length) => crypto.getRandomValues(new Uint8Array(length)),
  );
  if (problem !== undefined) {
    console.error(`✗ ${problem}`);
    process.exit(1);
  }
  console.log(
    '✓ the cloud save works on dev: stored, read back byte for byte, stored again, a stale write refused with 409, both versions listed, a burst of reads refused with 429 by the device limit',
  );
}
