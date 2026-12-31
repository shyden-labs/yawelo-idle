import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  appJwt,
  importAppKey,
  installationToken,
  readBoardPages,
  readRepoIssuePages,
  USER_AGENT,
} from './github';

/**
 * The roadmap App's side of GitHub (#341) in the unit suite (#1476): its
 * signing key in either PEM form, its JWT, the installation token it insists
 * holds exactly the three reads on the one repository, and the GraphQL pages
 * past the first. The roadmap tests check these inside workerd, which the
 * coverage figure leaves out (Shyden, 2026-12-29). The key is made here with
 * WebCrypto; GitHub's own PKCS#1 form is cut from its PKCS#8 export.
 */

const PERMISSIONS = {
  issues: 'read',
  metadata: 'read',
  organization_projects: 'read',
};

let keys: CryptoKeyPair;
let pkcs8: string;
let pkcs1: string;

/** `der` as PEM under `label`, 64 base64 characters a line. */
function pem(label: string, der: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...der));
  const lines = base64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const der = new Uint8Array(
    (await crypto.subtle.exportKey('pkcs8', keys.privateKey)) as ArrayBuffer,
  );
  // PrivateKeyInfo (RFC 5208): SEQUENCE (4 bytes), version (3), the
  // rsaEncryption algorithm (15), then the PKCS#1 key as an OCTET STRING
  // whose 4-byte header starts at 22.
  expect(der[22]).toBe(0x04);
  pkcs8 = pem('PRIVATE KEY', der);
  pkcs1 = pem('RSA PRIVATE KEY', der.slice(26));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const decoded = (part: string): unknown =>
  JSON.parse(atob(part.replaceAll('-', '+').replaceAll('_', '/')));

const base64urlBytes = (part: string): Uint8Array =>
  Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );

describe('importAppKey', () => {
  it('imports the PKCS#1 key GitHub hands out', async () => {
    const key = await importAppKey(pkcs1);
    expect(key.algorithm.name).toBe('RSASSA-PKCS1-v1_5');
    expect(key.usages).toEqual(['sign']);
  });

  it('imports the same key as PKCS#8', async () => {
    const key = await importAppKey(pkcs8);
    expect(key.type).toBe('private');
  });

  it('imports a key pasted with Windows line endings and blank lines round it', async () => {
    const key = await importAppKey(
      `\r\n${pkcs1.replaceAll('\n', '\r\n')}\r\n\r\n`,
    );
    expect(key.type).toBe('private');
  });

  it('refuses text that is not a PEM private key, naming the secret', async () => {
    await expect(importAppKey('not a key')).rejects.toThrow(
      'ROADMAP_APP_KEY is not a PEM private key',
    );
  });
});

describe('appJwt', () => {
  it('is issued a minute back and expires nine minutes ahead, by the App', async () => {
    const jwt = await appJwt('12345', pkcs1, 1_000_000);
    const [header, payload] = jwt.split('.');
    expect(decoded(header ?? '')).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(decoded(payload ?? '')).toEqual({
      iat: 999_940,
      exp: 1_000_540,
      iss: '12345',
    });
  });

  it('is signed by the App’s key, base64url with no padding', async () => {
    const jwt = await appJwt('12345', pkcs8, 1_000_000);
    const [header, payload, signature] = jwt.split('.');
    expect(signature).toMatch(/^[\w-]+$/);
    expect(
      await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        keys.publicKey,
        base64urlBytes(signature ?? ''),
        new TextEncoder().encode(`${header ?? ''}.${payload ?? ''}`),
      ),
    ).toBe(true);
  });
});

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

/** GitHub answering each call in turn with the next of `answers`. */
function github(answers: Response[]): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    sent.push({
      url,
      method: init.method ?? 'GET',
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const answer = answers.shift();
    if (answer === undefined) throw new Error(`no answer left for ${url}`);
    return Promise.resolve(answer);
  });
  return sent;
}

describe('installationToken', () => {
  const app = () => ({
    appId: '12345',
    key: pkcs1,
    org: 'shyden-labs',
    repoName: 'game',
  });
  const installation = (overrides: object = {}): Response =>
    Response.json({
      id: 77,
      repository_selection: 'selected',
      permissions: {
        metadata: 'read',
        organization_projects: 'read',
        issues: 'read',
      },
      ...overrides,
    });
  const issued = (overrides: object = {}): Response =>
    Response.json({
      token: 'ghs_token',
      permissions: PERMISSIONS,
      repositories: [{ name: 'game' }],
      ...overrides,
    });

  it('asks for a token on the one repository with exactly the three reads, and returns it', async () => {
    const sent = github([installation(), issued()]);
    expect(await installationToken(app(), 1_000_000)).toBe('ghs_token');
    expect(sent.map((s) => `${s.method} ${s.url}`)).toEqual([
      'GET https://api.github.com/orgs/shyden-labs/installation',
      'POST https://api.github.com/app/installations/77/access_tokens',
    ]);
    expect(sent[1]?.body).toEqual({
      repositories: ['game'],
      permissions: PERMISSIONS,
    });
    expect(sent[0]?.body).toBeUndefined();
    expect(sent[0]?.headers).toMatchObject({
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': USER_AGENT,
    });
    expect(sent[0]?.headers.Authorization).toMatch(
      /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/,
    );
  });

  it('refuses an App installed on every repository of the org', async () => {
    github([installation({ repository_selection: 'all' })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'the roadmap App is installed on every shyden-labs repository; install it on game only',
    );
  });

  it('refuses an installation holding any right beyond the three reads', async () => {
    github([
      installation({ permissions: { ...PERMISSIONS, contents: 'write' } }),
    ]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      /^the roadmap App’s installation has .*"contents":"write".*, not exactly /,
    );
  });

  it('refuses an installation that names no rights', async () => {
    github([installation({ permissions: null })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'the roadmap App’s installation has {}, not exactly',
    );
  });

  it('refuses a token issued with other rights than asked', async () => {
    github([installation(), issued({ permissions: { metadata: 'read' } })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'the roadmap App’s token has {"metadata":"read"}, not exactly',
    );
  });

  it('refuses a token that covers another repository', async () => {
    github([installation(), issued({ repositories: [{ name: 'other' }] })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'the roadmap App’s token covers ["other"], not ["game"]',
    );
  });

  it('refuses a token that names no repository', async () => {
    github([installation(), issued({ repositories: undefined })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'the roadmap App’s token covers [], not ["game"]',
    );
  });

  it('refuses any answer but 2xx, naming the call and its status', async () => {
    github([new Response(null, { status: 404 })]);
    await expect(installationToken(app(), 1_000_000)).rejects.toThrow(
      'GitHub refused GET /orgs/shyden-labs/installation: HTTP 404',
    );
  });
});

describe('the GraphQL pages past the first', () => {
  const boardPage = (hasNextPage: boolean, endCursor: string | null) =>
    Response.json({
      data: { node: { items: { pageInfo: { hasNextPage, endCursor } } } },
    });
  const issuePage = (hasNextPage: boolean, endCursor: string | null) =>
    Response.json({
      data: {
        repository: { issues: { pageInfo: { hasNextPage, endCursor } } },
      },
    });
  const cursors = (sent: Sent[]): unknown[] =>
    sent.map(
      (s) =>
        (s.body as { variables: { endCursor: unknown } }).variables.endCursor,
    );

  it('reads the board’s next page from where the last one ended', async () => {
    const sent = github([boardPage(true, 'c1'), boardPage(false, 'c2')]);
    expect(await readBoardPages('token', 'PVT_board')).toHaveLength(2);
    expect(cursors(sent)).toEqual([null, 'c1']);
  });

  it('reads the repository’s next issue page from where the last one ended', async () => {
    const sent = github([issuePage(true, 'i1'), issuePage(false, null)]);
    expect(
      await readRepoIssuePages('token', 'shyden-labs', 'game'),
    ).toHaveLength(2);
    expect(cursors(sent)).toEqual([null, 'i1']);
  });
});
