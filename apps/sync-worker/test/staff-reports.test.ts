import type { D1Database } from '@cloudflare/workers-types';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { bindings } from 'cf/config';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TestServer } from '@cloudflare/test-server';
import { createWorkerServer } from '../../../tests/support/create-covered-server';
import { throughDoor } from './door';
import { migrated, SYNC } from './server';

/**
 * The staff routes against real local D1 (#52 AC5; design §B.4), behind the
 * Access check. The team here is a server this test runs: it publishes the
 * key set it made where Access publishes a team's, and the Worker fetches it.
 */
const AUDIENCE = 'the-staff-app';
const LIST = 'https://sync.test/v1/staff/content-reports';

let team: Server;
let issuer: string;
let privateKey: CryptoKey;
let server: TestServer;
let db: D1Database;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  ({ privateKey } = pair);
  const keys = [{ ...(await exportJWK(pair.publicKey)), alg: 'RS256' }];
  team = createServer((request, response) => {
    response.statusCode = request.url === '/cdn-cgi/access/certs' ? 200 : 404;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ keys }));
  });
  await new Promise<void>((listening) => {
    team.listen(0, '127.0.0.1', listening);
  });
  issuer = `http://127.0.0.1:${String((team.address() as AddressInfo).port)}`;
  server = createWorkerServer({
    ...SYNC,
    envOverrides: {
      ...SYNC.envOverrides,
      ACCESS_TEAM: bindings.text(issuer),
      ACCESS_AUD: bindings.text(AUDIENCE),
    },
  });
  db = await migrated(server);
});

afterAll(async () => {
  await server.close();
  team.close();
});

const token = (audience = AUDIENCE, expires = '5m') =>
  new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(privateKey);

const asStaff = async () => ({ 'cf-access-jwt-assertion': await token() });

const list = (headers: Record<string, string>) =>
  server.fetch(LIST, throughDoor({ headers }));

const resolve = (id: string, headers: Record<string, string>) =>
  server.fetch(
    `${LIST}/${id}/resolve`,
    throughDoor({
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ outcome: 'accepted', reason: 'Corrected.' }),
    }),
  );

const ids = async () =>
  (
    await db
      .prepare('SELECT id FROM content_reports ORDER BY id')
      .all<{ id: string }>()
  ).results.map(({ id }) => id);

beforeEach(async () => {
  const insert = db.prepare(
    `INSERT INTO content_reports (id, created_at, course, kind, item_id,
       problem, suggestion, note, app_version, content_version, install_id)
     VALUES (?, ?, 'en-id', 'lexicon', ?, 'spelling', NULL, NULL, '0.1.0', 'c1', ?)`,
  );
  await db.batch([
    db.prepare('DELETE FROM content_reports'),
    insert.bind('newest', 3, 'halo', 'install-b'),
    insert.bind('oldest', 1, 'halo', 'install-a'),
    insert.bind('middle', 2, 'nasi', 'install-a'),
  ]);
});

describe('GET /v1/staff/content-reports (#52 AC5)', () => {
  it('lists the open reports oldest first, grouped by item, with how many are open', async () => {
    const response = await list(await asStaff());
    const body = (await response.json()) as {
      open: number;
      items: { itemId: string; reports: { id: string }[] }[];
    };
    expect([
      response.status,
      body.open,
      body.items.map(({ itemId, reports }) => [
        itemId,
        reports.map(({ id }) => id),
      ]),
    ]).toEqual([
      200,
      3,
      [
        ['halo', ['oldest', 'newest']],
        ['nasi', ['middle']],
      ],
    ]);
  });

  it('says none are open when none are', async () => {
    await db.prepare('DELETE FROM content_reports').run();
    const response = await list(await asStaff());
    expect([response.status, await response.json()]).toEqual([
      200,
      { open: 0, items: [] },
    ]);
  });
});

describe('POST /v1/staff/content-reports/:id/resolve (#52 AC5)', () => {
  it('deletes that report alone', async () => {
    const response = await resolve('middle', await asStaff());
    expect([response.status, await response.json(), await ids()]).toEqual([
      200,
      { id: 'middle', outcome: 'accepted' },
      ['newest', 'oldest'],
    ]);
  });

  it('answers 404 for a report that is not open, deleting nothing', async () => {
    const response = await resolve('unknown', await asStaff());
    expect([response.status, await ids()]).toEqual([
      404,
      ['middle', 'newest', 'oldest'],
    ]);
  });
});

describe('without a valid Access token (#52 AC5)', () => {
  const cases: [string, () => Promise<Record<string, string>>][] = [
    ['no token', () => Promise.resolve({})],
    [
      'an expired token',
      async () => ({
        'cf-access-jwt-assertion': await token(AUDIENCE, '-1m'),
      }),
    ],
    [
      'another application’s token',
      async () => ({ 'cf-access-jwt-assertion': await token('another-app') }),
    ],
  ];

  it.each(cases)(
    '%s: both routes answer 401 and nothing changes',
    async (_, headers) => {
      const sent = await headers();
      expect([
        (await list(sent)).status,
        (await resolve('middle', sent)).status,
        await ids(),
      ]).toEqual([401, 401, ['middle', 'newest', 'oldest']]);
    },
  );
});
