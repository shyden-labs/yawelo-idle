import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { versionOf } from '../../tools/review/decide.ts';
import { saveFile, startReview } from '../../tools/review/server.ts';

/** Decisions sent to the review tool's real server (#108 AC2, AC4, AC5). */
type Json = Record<string, unknown>;
type Pack = Record<string, Json[]>;

const FIXTURE = 'packages/content/test/fixtures/en-id.min.json';
let dir = '';
let file = '';
let server: Server | undefined;
let home = '';

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'review-'));
  file = join(dir, 'en-id.json');
  copyFileSync(FIXTURE, file);
  server = await startReview({ dir, port: 0 });
  home = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

afterEach(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

const course = (): Pack => JSON.parse(readFileSync(file, 'utf8')) as Pack;
const itemOf = (kind: string): Json => course()[kind]?.[0] ?? {};

const send = (
  fields: Json,
  { origin = home, kind = 'encounters', path = '/course/en-id?at=2' } = {},
): Promise<Response> => {
  const item = itemOf(kind);
  return fetch(`${home}${path}`, {
    method: 'POST',
    redirect: 'manual',
    headers: origin === '' ? {} : { origin },
    body: new URLSearchParams({
      kind,
      id: String(item['id']),
      version: versionOf(item),
      ...fields,
    }),
  });
};

const reject = { action: 'reject', reason: 'Wrong.' };

describe('a decision', () => {
  it('is written to the course file, and answers with the page it came from', async () => {
    const response = await send(reject);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/course/en-id?at=2');
    expect(itemOf('encounters')['review']).toMatchObject({
      status: 'rejected',
      history: [{ by: 'operator', change: 'Rejected: Wrong.' }],
    });
    expect(readdirSync(dir)).toEqual(['en-id.json']);
  });

  it('keeps both of two decisions sent together', async () => {
    const both = await Promise.all([
      send(reject),
      send(reject, { kind: 'motifs' }),
    ]);
    expect(both.map(({ status }) => status)).toEqual([303, 303]);
    expect(
      ['encounters', 'motifs'].map((kind) => itemOf(kind)['review']),
    ).toEqual([
      expect.objectContaining({ status: 'rejected' }),
      expect.objectContaining({ status: 'rejected' }),
    ]);
  });
});

describe('a refused decision leaves the file as it was', () => {
  it.each([
    ['from another site', reject, { origin: 'https://example.com' }, 403],
    ['from nowhere said', reject, { origin: '' }, 403],
    ['with no reason', { action: 'reject', reason: '' }, {}, 422],
    [
      'that breaks the schema',
      { action: 'edit', item: '{"id":"market"}' },
      {},
      422,
    ],
    ['on a changed item', { ...reject, version: 'old' }, {}, 409],
    ['of an unknown action', { action: 'publish' }, {}, 400],
    ['on an unknown kind', { ...reject, kind: 'secrets' }, {}, 400],
    ['on an unknown course', reject, { path: '/course/nowhere' }, 404],
    ['on the course list', reject, { path: '/' }, 404],
    [
      'of over a megabyte',
      { action: 'edit', item: 'x'.repeat(1024 * 1024) },
      {},
      413,
    ],
  ])('%s', async (_, fields, how, status) => {
    const before = readFileSync(file, 'utf8');
    expect((await send(fields, how)).status).toBe(status);
    expect(readFileSync(file, 'utf8')).toBe(before);
  });
});

describe('a write that fails part-way', () => {
  it('leaves the file as it was and nothing beside it', () => {
    const before = readFileSync(file, 'utf8');
    expect(() => {
      saveFile(file, 'half a fi', () => {
        throw new Error('the power went');
      });
    }).toThrow('the power went');
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(readdirSync(dir)).toEqual(['en-id.json']);
  });
});

describe('the keys', () => {
  it('are a script of the tool’s own, the only one its pages may run', async () => {
    const script = await fetch(`${home}/keys.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get('content-type')).toBe(
      'text/javascript; charset=utf-8',
    );
    const policy = (await fetch(home)).headers.get('content-security-policy');
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self'");
  });
});
