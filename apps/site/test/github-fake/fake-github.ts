import {
  BOARD_QUERY,
  REPO_ISSUES_QUERY,
} from '../../../../packages/progress/src/index';
import { boardPages } from '../../../../packages/progress/test/board-fixture';
import {
  FAKE_APP_ID,
  FAKE_BOARD_ID,
  FAKE_INSTALLATION_ID,
  FAKE_ORG,
  FAKE_REPO_NAME,
  FAKE_TOKEN,
  INSTALLED,
  type FakeConfig,
  type Permissions,
  type Seen,
} from './contract';

/**
 * A stand-in for api.github.com in the site Worker's roadmap tests (#341):
 * served on a loopback port (test/roadmap/github-server.ts) that the test
 * Worker forwards every api.github.com `fetch` to, so nothing reaches GitHub,
 * or called directly as `fetch` by tests that run worker/github.ts in Node.
 * It holds the Worker to what
 * GitHub itself checks: an RS256 JWT verified with the App's public key
 * (`iat`, `exp` within ten minutes, `iss` the App id), a User-Agent on every
 * request, the token request naming the repository, and the GraphQL query
 * being packages/progress's BOARD_QUERY or REPO_ISSUES_QUERY (#751). It
 * serves the shared board fixture with real `pageInfo`, one page per
 * request, and beside it the repository's issues that name the board.
 *
 * Tests steer it and read what it saw through `https://fake-github.test/…`
 * (`POST /reset`, `POST /configure`, `GET /seen`), called in the test's own
 * process (test/roadmap/harness.ts). Each test file makes its own, so no
 * state crosses files.
 */

const defaults = (): FakeConfig => ({
  repositorySelection: 'selected',
  installationPermissions: { ...INSTALLED },
  tokenPermissions: null,
  tokenRepositories: [FAKE_REPO_NAME],
  pages: null,
  graphqlStatus: 200,
  graphqlDelayMs: 0,
  graphqlErrors: null,
  endlessPages: false,
  totalCount: null,
  repoPages: null,
});

const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status });

const LEVELS = ['read', 'write'];

/**
 * The rights GitHub issues for a token request (REST "Create an installation
 * access token for an app"): the request's `permissions` when given, each no
 * higher than the installation's, else every right the installation holds.
 * `null` when the request asks beyond the installation; the docs name no
 * status for that, so the fake's 422 is assumed.
 */
function issuedRights(
  requested: unknown,
  installation: Permissions,
): Permissions | null {
  if (requested === undefined) return { ...installation };
  const asked = requested as Permissions;
  const within = Object.entries(asked).every(
    ([right, level]) =>
      installation[right] !== undefined &&
      LEVELS.indexOf(level) >= 0 &&
      LEVELS.indexOf(level) <= LEVELS.indexOf(installation[right]),
  );
  return within ? { ...asked } : null;
}

/** The bytes of a base64url `part`, as a JWT carries them (RFC 7515 §2). */
function base64urlBytes(part: string): Uint8Array<ArrayBuffer> {
  const base64 = part.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => Number(char.codePointAt(0)));
}

/** The DER bytes of a PEM public key (RFC 7468). */
function pemBytes(pem: string): Uint8Array<ArrayBuffer> {
  return base64urlBytes(pem.replaceAll(/-----[A-Z ]+-----|\s/g, ''));
}

function decode(part: string): unknown {
  return JSON.parse(new TextDecoder().decode(base64urlBytes(part)));
}

/** Whether `signature` is `publicKey`'s RS256 signature of `signed`. */
async function signedBy(
  publicKey: string,
  signed: string,
  signature: string,
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'spki',
    pemBytes(publicKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  try {
    return await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64urlBytes(signature),
      new TextEncoder().encode(signed),
    );
  } catch {
    // A signature that is not base64url is no signature at all.
    return false;
  }
}

/** The JWT's claims when GitHub would accept it, or why it would not. */
async function verifyJwt(
  authorization: string | null,
  publicKey: string,
): Promise<{ claims: NonNullable<Seen['claims']> } | { refused: string }> {
  const jwt = /^Bearer (.+)$/.exec(authorization ?? '')?.[1];
  const parts = jwt?.split('.');
  if (parts?.length !== 3) return { refused: 'no Bearer JWT' };
  const [header, payload, signature] = parts as [string, string, string];
  if (!(await signedBy(publicKey, `${header}.${payload}`, signature)))
    return { refused: 'bad signature' };
  const head = decode(header) as { alg?: string };
  if (head.alg !== 'RS256') return { refused: 'not RS256' };
  const claims = decode(payload) as { iat: number; exp: number; iss: string };
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== FAKE_APP_ID) return { refused: 'wrong iss' };
  if (claims.exp - claims.iat > 600) return { refused: 'longer than 10 min' };
  if (claims.exp <= now) return { refused: 'expired' };
  if (claims.iat > now + 60) return { refused: 'issued in the future' };
  return { claims };
}

/** Every item on the pages served, as GitHub counts the board (#703). */
function itemCount(pages: unknown[]): number {
  return pages.reduce<number>((sum, page) => {
    const nodes = (
      page as { data?: { node?: { items?: { nodes?: unknown } } } }
    ).data?.node?.items?.nodes;
    return sum + (Array.isArray(nodes) ? nodes.length : 0);
  }, 0);
}

/** The fixture page at `index`, with the `totalCount` and `pageInfo` GitHub adds. */
function pageAt(
  pages: unknown[],
  index: number,
  endless: boolean,
  totalCount: number,
): unknown {
  const page = structuredClone(pages[index]) as {
    data: { node: { items: Record<string, unknown> } };
  };
  page.data.node.items['totalCount'] = totalCount;
  page.data.node.items['pageInfo'] = {
    hasNextPage: endless || index < pages.length - 1,
    endCursor: String(index + 1),
  };
  return page;
}

/**
 * One page of the repository's issues as REPO_ISSUES_QUERY returns it, as
 * GitHub would serve it beside these board pages (#751): every issue of the
 * repository the board holds, each naming the board.
 */
function issuesOnBoard(pages: unknown[]): unknown {
  const repo = `${FAKE_ORG}/${FAKE_REPO_NAME}`;
  const numbers = pages.flatMap((page) => {
    const nodes = (
      page as {
        data?: {
          node?: {
            items?: {
              nodes?: {
                content?: {
                  __typename?: string;
                  number?: number;
                  repository?: { nameWithOwner?: string };
                } | null;
              }[];
            };
          };
        };
      }
    ).data?.node?.items?.nodes;
    return (nodes ?? []).flatMap(({ content }) =>
      content?.__typename === 'Issue' &&
      content.repository?.nameWithOwner === repo &&
      content.number !== undefined
        ? [content.number]
        : [],
    );
  });
  return {
    data: {
      repository: {
        issues: {
          totalCount: numbers.length,
          nodes: numbers.map((number) => ({
            number,
            // Older than any read (#877).
            createdAt: '2026-01-01T00:00:00Z',
            projectItems: {
              totalCount: 1,
              nodes: [{ project: { id: FAKE_BOARD_ID } }],
            },
          })),
        },
      },
    },
  };
}

/**
 * The issues page at `index`, with the `pageInfo` GitHub adds; a page a test
 * served without issues stays as it was.
 */
function issuePageAt(
  pages: unknown[],
  index: number,
  endless: boolean,
): unknown {
  const page = structuredClone(pages[index]) as {
    data?: { repository?: { issues?: Record<string, unknown> } | null };
  };
  const issues = page.data?.repository?.issues;
  if (issues !== undefined)
    issues['pageInfo'] = {
      hasNextPage: endless || index < pages.length - 1,
      endCursor: String(index + 1),
    };
  return page;
}

/** The outbound handler and its state, for one test run. */
export function fakeGitHub(
  publicKey: string,
): (request: Request) => Promise<Response> {
  let config = defaults();
  let seen: Seen[] = [];

  return async (request) => {
    const url = new URL(request.url);
    if (url.hostname === 'fake-github.test') {
      if (url.pathname === '/reset') {
        config = defaults();
        seen = [];
        return json({ ok: true });
      }
      if (url.pathname === '/configure') {
        config = {
          ...config,
          ...((await request.json()) as Partial<FakeConfig>),
        };
        return json({ ok: true });
      }
      if (url.pathname === '/seen') return json(seen);
      return json({ message: 'no such control' }, 404);
    }

    const record: Seen = {
      method: request.method,
      url: request.url,
      userAgent: request.headers.get('User-Agent'),
    };
    seen.push(record);
    if (url.hostname !== 'api.github.com')
      return json(
        { message: `the fake serves api.github.com only, not ${url.hostname}` },
        502,
      );
    // GitHub refuses any request without a User-Agent.
    if (record.userAgent === null || record.userAgent === '')
      return json(
        { message: 'Request forbidden by administrative rules.' },
        403,
      );

    const app = `/orgs/${FAKE_ORG}/installation`;
    const tokens = `/app/installations/${String(FAKE_INSTALLATION_ID)}/access_tokens`;
    if (url.pathname === app || url.pathname === tokens) {
      const verdict = await verifyJwt(
        request.headers.get('Authorization'),
        publicKey,
      );
      if ('refused' in verdict)
        return json(
          {
            message: `A JSON web token could not be decoded (${verdict.refused})`,
          },
          401,
        );
      record.claims = verdict.claims;
      if (url.pathname === app && request.method === 'GET')
        return json({
          id: FAKE_INSTALLATION_ID,
          repository_selection: config.repositorySelection,
          permissions: config.installationPermissions,
        });
      if (url.pathname === tokens && request.method === 'POST') {
        const body = (await request.json()) as {
          repositories?: unknown;
          permissions?: unknown;
        };
        if (
          JSON.stringify(body.repositories) !== JSON.stringify([FAKE_REPO_NAME])
        )
          return json(
            { message: 'the token request must name the one repository' },
            422,
          );
        const rights = issuedRights(
          body.permissions,
          config.installationPermissions,
        );
        if (rights === null)
          return json(
            {
              message:
                'The permissions requested are not granted to this installation.',
            },
            422,
          );
        return json(
          {
            token: FAKE_TOKEN,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
            permissions: config.tokenPermissions ?? rights,
            repositories: config.tokenRepositories.map((name) => ({ name })),
          },
          201,
        );
      }
    }

    if (url.pathname === '/graphql' && request.method === 'POST') {
      if (request.headers.get('Authorization') !== `Bearer ${FAKE_TOKEN}`)
        return json({ message: 'Bad credentials' }, 401);
      const body = (await request.json()) as {
        query?: string;
        variables?: {
          id?: string;
          owner?: string;
          name?: string;
          endCursor?: string | null;
        };
      };
      record.cursor = body.variables?.endCursor ?? null;
      if (body.query !== BOARD_QUERY && body.query !== REPO_ISSUES_QUERY)
        return json({
          errors: [
            {
              message:
                'the fake answers BOARD_QUERY and REPO_ISSUES_QUERY only',
            },
          ],
        });
      record.query = body.query === BOARD_QUERY ? 'board' : 'issues';
      if (
        record.query === 'issues' &&
        (body.variables?.owner !== FAKE_ORG ||
          body.variables.name !== FAKE_REPO_NAME)
      )
        return json({
          data: { repository: null },
          errors: [
            {
              message: `Could not resolve to a Repository with the name '${String(body.variables?.owner)}/${String(body.variables?.name)}'.`,
            },
          ],
        });
      if (record.query === 'board' && body.variables?.id !== FAKE_BOARD_ID)
        return json({ data: { node: null } });
      if (config.graphqlDelayMs > 0)
        await new Promise((resolve) =>
          setTimeout(resolve, config.graphqlDelayMs),
        );
      if (config.graphqlStatus !== 200)
        return json({ message: 'Server Error' }, config.graphqlStatus);
      if (config.graphqlErrors !== null)
        return json({ errors: config.graphqlErrors });
      const pages =
        config.pages ?? boardPages(new Date().toISOString().slice(0, 10));
      const index = record.cursor === null ? 0 : Number(record.cursor);
      if (record.query === 'issues') {
        const issues = config.repoPages ?? [issuesOnBoard(pages)];
        return json(
          issuePageAt(
            issues,
            config.endlessPages ? 0 : index,
            config.endlessPages,
          ),
        );
      }
      return json(
        pageAt(
          pages,
          config.endlessPages ? 0 : index,
          config.endlessPages,
          config.totalCount ?? itemCount(pages),
        ),
      );
    }

    return json({ message: 'Not Found' }, 404);
  };
}
