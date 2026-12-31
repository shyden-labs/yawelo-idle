import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roadmapItems } from '@yawelo-idle/progress';
import {
  boardPages,
  FIXTURE_BOARD_ID,
  FIXTURE_REPO,
  FIXTURE_TITLE,
  fixtureCardId,
} from '../../../packages/progress/test/board-fixture';
import { installationToken, readBoardAndIssues } from './github';
import { Roadmap, type RoadmapEnv } from './roadmap';
import type { Witness } from './witness';

/**
 * The `Roadmap` Durable Object (#341, spec §5.2 items 3–6) in the unit suite
 * (#1476): its storage, sockets and GitHub stood in, the shared board fixture
 * read through the real accounting. The roadmap tests drive the same object
 * inside workerd, which the coverage figure leaves out (Shyden, 2026-12-29).
 */

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    readonly ctx: unknown;
    readonly env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

/** What the fake GitHub serves, and a gate that holds its answer. */
const github = vi.hoisted(() => ({
  board: [] as unknown[],
  /** `null`: the issues the board names, as GitHub serves them beside it. */
  issues: null as unknown[] | null,
  failure: undefined as Error | undefined,
  gate: null as Promise<void> | null,
}));

vi.mock('./github', () => ({
  installationToken: vi.fn(() => Promise.resolve('installation-token')),
  readBoardAndIssues: vi.fn(async () => {
    if (github.gate !== null) await github.gate;
    if (github.failure !== undefined) throw github.failure;
    return {
      board: servedBoard(github.board),
      issues: structuredClone(github.issues ?? issuesOn(github.board)),
    };
  }),
}));

const GRACE_MS = 120_000;
const T0 = Date.now();
const CHANGED_AT = new Date(T0).toISOString();
const today = () => new Date().toISOString().slice(0, 10);

interface FixtureNode {
  id: string;
  updatedAt: string;
  content: {
    number: number;
    title: string;
    state: string;
    stateReason: string | null;
    closedAt: string | null;
    updatedAt: string;
  };
}
type FixturePages = { data: { node: { items: { nodes: FixtureNode[] } } } }[];

const fixturePages = () => boardPages(today()) as FixturePages;

interface RawContent {
  __typename?: string;
  number?: number;
  repository?: { nameWithOwner?: string };
}

/** `board` as GitHub serves it: every page counts all the board's items. */
function servedBoard(board: unknown[]): unknown[] {
  const pages = structuredClone(board) as {
    data: { node: { items: { nodes: unknown[]; totalCount?: number } } };
  }[];
  const total = pages.reduce((n, p) => n + p.data.node.items.nodes.length, 0);
  for (const page of pages) page.data.node.items.totalCount = total;
  return pages;
}

/**
 * The repository's issues page GitHub serves beside `board` (#751), as the
 * fake GitHub makes it: each of this repository's issues on the board,
 * naming it, older than any read (#877).
 */
function issuesOn(board: unknown[]): unknown[] {
  const numbers = (
    board as {
      data: { node: { items: { nodes: { content?: RawContent | null }[] } } };
    }[]
  ).flatMap((page) =>
    page.data.node.items.nodes.flatMap(({ content }) =>
      content?.__typename === 'Issue' &&
      content.repository?.nameWithOwner === FIXTURE_REPO &&
      content.number !== undefined
        ? [content.number]
        : [],
    ),
  );
  return [
    {
      data: {
        repository: {
          issues: {
            totalCount: numbers.length,
            pageInfo: { hasNextPage: false, endCursor: null },
            nodes: numbers.map((number) => ({
              number,
              createdAt: '2026-01-01T00:00:00Z',
              projectItems: {
                totalCount: 1,
                nodes: [{ project: { id: FIXTURE_BOARD_ID } }],
              },
            })),
          },
        },
      },
    },
  ];
}

/** The fixture board with more stories, numbered from 99. */
function boardWithExtraStory(extra = 1): unknown[] {
  const pages = fixturePages();
  const last = pages.at(-1)?.data.node.items.nodes;
  const template = last?.at(-1);
  if (last === undefined || template === undefined)
    throw new Error('the fixture has no story to copy');
  for (let n = 0; n < extra; n += 1)
    last.push({
      ...structuredClone(template),
      id: fixtureCardId(99 + n),
      updatedAt: CHANGED_AT,
      content: {
        ...structuredClone(template.content),
        number: 99 + n,
        title: `Extra story ${String(99 + n)}`,
        updatedAt: CHANGED_AT,
      },
    });
  return pages;
}

/** The fixture board with story #9 closed at CHANGED_AT. */
function boardWithStoryNineClosed(): unknown[] {
  const pages = fixturePages();
  const nine = pages
    .flatMap((p) => p.data.node.items.nodes)
    .find((n) => n.content.number === 9);
  if (nine === undefined) throw new Error('the fixture has no story 9');
  nine.updatedAt = CHANGED_AT;
  Object.assign(nine.content, {
    state: 'CLOSED',
    stateReason: 'COMPLETED',
    closedAt: CHANGED_AT,
    updatedAt: CHANGED_AT,
  });
  return pages;
}

const storyNineClosed: Witness = {
  kind: 'issue',
  number: 9,
  updatedAt: CHANGED_AT,
  gone: false,
};
const cardAdded = (number = 99): Witness => ({
  kind: 'item',
  id: fixtureCardId(number),
  updatedAt: CHANGED_AT,
  gone: false,
});

interface FakeSocket {
  sent: string[];
  send(message: string): void;
  close: ReturnType<typeof vi.fn>;
}
function fakeSocket(): FakeSocket {
  const sent: string[] = [];
  return { sent, send: (message) => sent.push(message), close: vi.fn() };
}

/** A Durable Object's state: a storage map, its sockets, its load. */
function fakeState(saved?: Record<string, unknown>) {
  const store = new Map<string, unknown>();
  if (saved !== undefined) store.set('state', structuredClone(saved));
  const sockets: FakeSocket[] = [];
  let loading: Promise<void> = Promise.resolve();
  const ctx = {
    storage: {
      get: (key: string) => Promise.resolve(structuredClone(store.get(key))),
      put: (key: string, value: unknown) => {
        store.set(key, structuredClone(value));
        return Promise.resolve();
      },
    },
    blockConcurrencyWhile: (load: () => Promise<void>) => (loading = load()),
    setWebSocketAutoResponse: vi.fn(),
    acceptWebSocket: (socket: FakeSocket) => sockets.push(socket),
    getWebSockets: () => sockets,
  };
  return { ctx, store, sockets, loaded: () => loading };
}

/** The Durable Object with its clock and version set by the test. */
class TestRoadmap extends Roadmap {
  clock: number | undefined = T0;
  versionId: string | undefined = 'v1';
  override now(): number {
    return this.clock ?? super.now();
  }
  override version(): string {
    return this.versionId ?? super.version();
  }
  /** The visit's read, if one runs. */
  settled(): Promise<void> {
    return this.refreshing ?? Promise.resolve();
  }
}

const ENV = {
  ROADMAP_APP_ID: '1234',
  ROADMAP_APP_KEY: 'the-app-key',
  ROADMAP_REPO: FIXTURE_REPO,
  ROADMAP_BOARD_ID: FIXTURE_BOARD_ID,
  ROADMAP_BOARD_TITLE: FIXTURE_TITLE,
  CF_VERSION_METADATA: { id: 'deployed-version' },
};

async function roadmap(
  saved?: Record<string, unknown>,
  env: Record<string, unknown> = ENV,
) {
  const state = fakeState(saved);
  const object = new TestRoadmap(
    state.ctx as unknown as DurableObjectState,
    env as unknown as RoadmapEnv,
  );
  await state.loaded();
  return { object, ...state };
}

/** Lets a gated read go on, once everything waiting on it has run. */
function hold(): () => Promise<void> {
  let open: () => void = () => undefined;
  github.gate = new Promise((resolve) => (open = resolve));
  return async () => {
    github.gate = null;
    open();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
}

const reads = () => vi.mocked(readBoardAndIssues).mock.calls.length;

/** The 101 a socket upgrade answers with, which Node's Response refuses. */
class UpgradeResponse {
  readonly status: number;
  readonly webSocket: unknown;
  readonly body: unknown;
  constructor(body: unknown, init: { status: number; webSocket?: unknown }) {
    this.body = body;
    this.status = init.status;
    this.webSocket = init.webSocket ?? null;
  }
}

let pairs: FakeSocket[][];

beforeEach(() => {
  github.board = fixturePages();
  github.issues = null;
  github.failure = undefined;
  github.gate = null;
  pairs = [];
  vi.stubGlobal(
    'WebSocketRequestResponsePair',
    class {
      readonly request: string;
      readonly response: string;
      constructor(request: string, response: string) {
        this.request = request;
        this.response = response;
      }
    },
  );
  vi.stubGlobal(
    'WebSocketPair',
    class {
      0: FakeSocket;
      1: FakeSocket;
      constructor() {
        this[0] = fakeSocket();
        this[1] = fakeSocket();
        pairs.push([this[0], this[1]]);
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('starting', () => {
  it('answers ping with pong without waking, and keeps the saved state', async () => {
    const { object, ctx } = await roadmap({
      lastCheckAt: T0,
      drift: 2,
      lastStaleReadAt: T0,
    });
    expect(ctx.setWebSocketAutoResponse).toHaveBeenCalledOnce();
    expect(ctx.setWebSocketAutoResponse.mock.calls[0]?.[0]).toEqual({
      request: 'ping',
      response: 'pong',
    });
    const health = await object.health();
    expect(reads()).toBe(0);
    expect(health).toEqual({
      lastEventAt: null,
      lastCheckAt: CHANGED_AT,
      version: 0,
      drift: 2,
      driftTotal: 0,
      lastDriftAt: null,
      pendingDriftSince: null,
      staleReads: 0,
      lastStaleReadAt: CHANGED_AT,
      unseenEvents: 0,
      readFailingSince: null,
      readError: null,
      dropped: { draft: 0, pullRequest: 0, anotherRepository: 0 },
    });
  });

  it('starts empty when nothing was saved, on the wall clock and the deployed version', async () => {
    const { object, store } = await roadmap();
    object.clock = undefined;
    object.versionId = undefined;
    const before = Date.now();
    const health = await object.health();
    const checkedAt = Date.parse(health.lastCheckAt ?? '');
    expect(checkedAt).toBeGreaterThanOrEqual(before);
    expect(checkedAt).toBeLessThanOrEqual(Date.now());
    expect(store.get('state')).toMatchObject({
      checkedByVersion: 'deployed-version',
    });
  });
});

describe('reading the board', () => {
  it('reads on the first health request as version 1, counting what it leaves off', async () => {
    const { object, store } = await roadmap();
    const health = await object.health();
    expect(health.version).toBe(1);
    expect(health.lastCheckAt).toBe(CHANGED_AT);
    expect(vi.mocked(installationToken).mock.calls[0]?.[0]).toEqual({
      appId: '1234',
      key: 'the-app-key',
      org: 'shyden-labs',
      repoName: 'fixture',
    });
    expect(vi.mocked(readBoardAndIssues).mock.calls[0]).toEqual([
      'installation-token',
      FIXTURE_BOARD_ID,
      'shyden-labs',
      'fixture',
    ]);
    const { items } = roadmapItems(fixturePages(), FIXTURE_REPO);
    expect(health.dropped).toEqual({
      draft: 0,
      pullRequest: 0,
      anotherRepository: 0,
    });
    const snapshot = await object.snapshot();
    expect(snapshot?.version).toBe(1);
    expect(snapshot?.stale).toBe(false);
    expect(snapshot?.readFailed).toBe(false);
    // 7 is post-launch and 8 closed as not planned: neither is public (#840).
    expect(items.map((i) => i.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(snapshot?.items.map((i) => i.number)).toEqual([1, 2, 3, 4, 5, 6, 9]);
    expect(store.get('state')).toMatchObject({
      lastGoodReadAt: T0,
      checkedByVersion: 'v1',
    });
  });

  // Never shown (spec §5.2 item 1): a dropped card is counted, never named.
  it.each([
    ['draft', { __typename: 'DraftIssue', title: 'Secret draft idea' }],
    [
      'pullRequest',
      { __typename: 'PullRequest', title: 'Secret pull request' },
    ],
    [
      'anotherRepository',
      {
        __typename: 'Issue',
        number: 7,
        title: 'Secret other-repo issue',
        state: 'OPEN',
        stateReason: null,
        createdAt: '2026-10-01T00:00:00Z',
        closedAt: null,
        labels: { totalCount: 0, nodes: [] },
        repository: { nameWithOwner: 'shyden-labs/elsewhere' },
      },
    ],
  ])(
    'counts a %s card it leaves off, never naming it',
    async (key, content) => {
      const pages = fixturePages() as unknown as {
        data: { node: { items: { nodes: unknown[] } } };
      }[];
      pages[0]?.data.node.items.nodes.push({
        id: 'PVTI_stray',
        updatedAt: CHANGED_AT,
        estimate: null,
        content,
      });
      github.board = pages;
      const { object, store } = await roadmap();
      const health = await object.health();
      expect(health.readError).toBeNull();
      expect(health.dropped).toEqual({
        draft: 0,
        pullRequest: 0,
        anotherRepository: 0,
        [key]: 1,
      });
      expect(JSON.stringify(await object.snapshot())).not.toContain('Secret');
      // A card that is no issue of this repository has no number to know it by.
      const { known } = store.get('state') as { known: Record<string, number> };
      expect(known).not.toHaveProperty('PVTI_stray');
      expect(known[fixtureCardId(9)]).toBe(9);
    },
  );

  it('keeps the version when a read finds the same board', async () => {
    const { object } = await roadmap();
    await object.check();
    await object.check();
    expect(reads()).toBe(2);
    expect((await object.health()).version).toBe(1);
  });

  it('raises the version when an event finds the board changed, sending it to every open page', async () => {
    const { object, ctx } = await roadmap();
    await object.check();
    const open = fakeSocket();
    ctx.acceptWebSocket(open);
    github.board = boardWithExtraStory();
    object.clock = T0 + 60_000;
    await object.changed(cardAdded());
    const health = await object.health();
    expect(health.version).toBe(2);
    expect(health.lastEventAt).toBe(new Date(T0 + 60_000).toISOString());
    expect(health.drift).toBe(0);
    expect(open.sent).toHaveLength(1);
    expect(JSON.parse(open.sent[0] ?? '')).toMatchObject({
      version: 2,
      stale: false,
      readFailed: false,
    });
  });

  it('an event’s read is no check: the deployed code still owes one', async () => {
    const { object, store } = await roadmap();
    await object.changed(null);
    expect(reads()).toBe(1);
    expect(store.get('state')).toMatchObject({
      lastEventAt: T0,
      lastCheckAt: null,
      lastGoodReadAt: T0,
      checkedByVersion: null,
      owed: [],
    });
  });
});

describe('a failed read', () => {
  it('says the App key is missing, keeping nothing', async () => {
    const env: Record<string, unknown> = { ...ENV };
    delete env.ROADMAP_APP_KEY;
    const { object } = await roadmap(undefined, env);
    const health = await object.health();
    expect(reads()).toBe(0);
    expect(health.readError).toBe('ROADMAP_APP_KEY is not set');
    expect(health.readFailingSince).toBe(CHANGED_AT);
    expect(health.version).toBe(0);
    expect(await object.snapshot()).toBeNull();
  });

  it('keeps the first failure’s time and a thrown value that is not an Error, then clears on a good read', async () => {
    const { object } = await roadmap();
    await object.check();
    // A thrown value that is not an Error: its text is the read's error.
    vi.mocked(readBoardAndIssues)
      .mockRejectedValueOnce('GitHub said no')
      .mockRejectedValueOnce('GitHub said no');
    object.clock = T0 + 1_000;
    await object.check();
    object.clock = T0 + 2_000;
    await object.check();
    const failing = await object.health();
    expect(failing.readError).toBe('GitHub said no');
    expect(failing.readFailingSince).toBe(new Date(T0 + 1_000).toISOString());
    expect(failing.version).toBe(1);
    expect((await object.snapshot())?.readFailed).toBe(true);
    await object.check();
    const good = await object.health();
    expect(good.readError).toBeNull();
    expect(good.readFailingSince).toBeNull();
  });

  it.each([
    ['', '', ''],
    ['shyden-labs', 'shyden-labs', ''],
  ])(
    'asks for the installation with repository %j as owner %j and name %j',
    async (repo, org, repoName) => {
      const { object } = await roadmap(undefined, {
        ...ENV,
        ROADMAP_REPO: repo,
      });
      await object.check();
      expect(vi.mocked(installationToken).mock.calls[0]?.[0]).toMatchObject({
        org,
        repoName,
      });
      expect((await object.health()).readError).not.toBeNull();
    },
  );
});

describe('drift', () => {
  it('counts a difference the check found with no event, once the grace has passed', async () => {
    const { object } = await roadmap();
    await object.check();
    github.board = boardWithExtraStory();
    object.clock = T0 + 600_000;
    await object.check();
    const pending = await object.health();
    expect(pending.pendingDriftSince).toBe(
      new Date(T0 + 600_000).toISOString(),
    );
    expect(pending.drift).toBe(0);
    object.clock = T0 + 600_000 + GRACE_MS + 1;
    const health = await object.health();
    expect(health.drift).toBe(1);
    expect(health.driftTotal).toBe(1);
    expect(health.lastDriftAt).toBe(new Date(T0 + 600_000).toISOString());
    expect(health.pendingDriftSince).toBeNull();
  });

  it('counts no drift when the late webhook arrives within the grace', async () => {
    const { object } = await roadmap();
    await object.check();
    github.board = boardWithExtraStory();
    object.clock = T0 + 600_000;
    await object.check();
    object.clock += GRACE_MS;
    await object.changed(cardAdded());
    object.clock += GRACE_MS + 1;
    const health = await object.health();
    expect(health.drift).toBe(0);
    expect(health.driftTotal).toBe(0);
  });

  it('lets a late webhook explain its own card only', async () => {
    const { object } = await roadmap();
    await object.check();
    github.board = boardWithExtraStory();
    object.clock = T0 + 600_000;
    await object.check();
    object.clock += 1_000;
    await object.changed(storyNineClosed);
    object.clock += GRACE_MS + 1;
    expect((await object.health()).drift).toBe(1);
  });

  it('clears drift once a webhook delivers a change before the check finds it', async () => {
    const { object } = await roadmap();
    await object.check();
    github.board = boardWithExtraStory(1);
    object.clock = T0 + 600_000;
    await object.check();
    object.clock += GRACE_MS + 1;
    expect((await object.health()).drift).toBe(1);
    github.board = boardWithExtraStory(2);
    object.clock += 60_000;
    await object.changed(cardAdded(100));
    const health = await object.health();
    expect(health.drift).toBe(0);
    expect(health.driftTotal).toBe(1);
  });

  it('keeps the latest drift time when two cards drift', async () => {
    const { object } = await roadmap({
      lastCheckAt: T0,
      pending: { '7': T0 + 5_000, '8': T0 + 1_000 },
    });
    expect((await object.health()).pendingDriftSince).toBe(
      new Date(T0 + 1_000).toISOString(),
    );
    object.clock = T0 + 5_000 + GRACE_MS + 1;
    const health = await object.health();
    expect(health.drift).toBe(2);
    expect(health.lastDriftAt).toBe(new Date(T0 + 5_000).toISOString());
  });
});

describe('a read behind its webhook (#689)', () => {
  it('counts the late read, and no drift once the check finds the change', async () => {
    const { object } = await roadmap();
    await object.check();
    object.clock = T0 + 60_000;
    await object.changed(storyNineClosed);
    github.board = boardWithStoryNineClosed();
    object.clock += 600_000;
    await object.check();
    object.clock += GRACE_MS + 1;
    const health = await object.health();
    expect(health.version).toBe(2);
    expect(health.drift).toBe(0);
    expect(health.staleReads).toBe(1);
    expect(health.lastStaleReadAt).toBe(new Date(T0 + 60_000).toISOString());
    expect(health.unseenEvents).toBe(0);
  });

  it('drops a webhook no check shows within the grace, counting it unseen', async () => {
    const { object } = await roadmap();
    await object.check();
    object.clock = T0 + 60_000;
    await object.changed(storyNineClosed);
    object.clock += 600_000;
    await object.check();
    const health = await object.health();
    expect(health.unseenEvents).toBe(1);
    expect(health.staleReads).toBe(2);
    expect(health.drift).toBe(0);
  });
});

describe('coalescing', () => {
  it('reads once more for events that arrive during a read, and a check waits for them', async () => {
    const { object } = await roadmap();
    await object.check();
    const release = hold();
    const first = object.changed(null);
    const second = object.changed(null);
    const third = object.changed(null);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const check = object.check();
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The check waits for the events' reads: only the first event's has begun.
    expect(reads()).toBe(2);
    await release();
    await Promise.all([first, second, third, check]);
    // The first check, the first event's read, one for the two that came
    // during it, then the check that waited.
    expect(reads()).toBe(4);
  });
});

describe('reading on visit (#1074)', () => {
  it('waits for the first visit’s read', async () => {
    const { object } = await roadmap();
    const snapshot = await object.snapshot();
    expect(snapshot?.version).toBe(1);
    expect(snapshot?.stale).toBe(false);
  });

  it('does not read when the last good read is 10:00 old, by this version', async () => {
    const { object } = await roadmap();
    await object.snapshot();
    object.clock = T0 + 600_000;
    await object.snapshot();
    expect(reads()).toBe(1);
  });

  it('reads at 10:01, serving the board stale meanwhile, one read for every visit', async () => {
    const { object } = await roadmap();
    await object.snapshot();
    object.clock = T0 + 600_001;
    const release = hold();
    expect((await object.snapshot())?.stale).toBe(true);
    expect((await object.snapshot())?.stale).toBe(true);
    await release();
    await object.settled();
    expect(reads()).toBe(2);
    expect((await object.snapshot())?.stale).toBe(false);
  });

  it('reads when the last good check was made by another version', async () => {
    const { object } = await roadmap();
    await object.snapshot();
    object.versionId = 'v2';
    await object.snapshot();
    await object.settled();
    expect(reads()).toBe(2);
  });

  it('does not ask a failing GitHub again within 10 minutes, then does', async () => {
    const { object } = await roadmap();
    github.failure = new Error('rate limited');
    expect(await object.snapshot()).toBeNull();
    object.clock = T0 + 600_000;
    await object.snapshot();
    expect(reads()).toBe(1);
    object.clock = T0 + 600_001;
    github.failure = undefined;
    await object.snapshot();
    await object.settled();
    expect(reads()).toBe(2);
    expect((await object.snapshot())?.readFailed).toBe(false);
  });
});

describe('the live socket', () => {
  beforeEach(() => {
    vi.stubGlobal('Response', UpgradeResponse);
  });

  const upgrade = () =>
    new Request('https://roadmap.test/api/roadmap/live', {
      headers: { Upgrade: 'websocket' },
    });

  it('refuses a request that is not a WebSocket upgrade', async () => {
    const { object, sockets } = await roadmap();
    const response = object.fetch(
      new Request('https://roadmap.test/api/roadmap/live'),
    ) as unknown as UpgradeResponse;
    expect(response.status).toBe(426);
    expect(response.body).toBe('expected a WebSocket upgrade');
    expect(sockets).toHaveLength(0);
  });

  it('sends the board on connect when it is fresh, handing back the client end', async () => {
    const { object, sockets } = await roadmap();
    await object.check();
    const response = object.fetch(upgrade()) as unknown as UpgradeResponse;
    const [client, server] = pairs[0] ?? [];
    expect(response.status).toBe(101);
    expect(response.webSocket).toBe(client);
    expect(sockets).toEqual([server]);
    expect(server?.sent.map((m) => JSON.parse(m) as unknown)).toEqual([
      expect.objectContaining({ version: 1, stale: false }),
    ]);
    expect(reads()).toBe(1);
  });

  it('sends nothing on connect while there is no board and reads are failing', async () => {
    const { object } = await roadmap();
    github.failure = new Error('down');
    await object.check();
    object.fetch(upgrade());
    expect(pairs[0]?.[1]?.sent).toEqual([]);
    expect(reads()).toBe(1);
  });

  it('starts a read on a stale board, sending it stale, then fresh once, never twice', async () => {
    const { object } = await roadmap();
    await object.check();
    github.board = boardWithExtraStory();
    object.clock = T0 + 600_001;
    const release = hold();
    object.fetch(upgrade());
    await release();
    await object.settled();
    const sent = pairs[0]?.[1]?.sent.map(
      (m) => JSON.parse(m) as { version: number; stale: boolean },
    );
    expect(sent?.map(({ version, stale }) => ({ version, stale }))).toEqual([
      { version: 1, stale: true },
      { version: 2, stale: false },
    ]);
  });

  it.each([
    [1000, 'bye', [1000, 'bye']],
    [1005, '', []],
  ])(
    'answers a close with code %i as the protocol allows',
    async (code, reason, echoed) => {
      const { object } = await roadmap();
      const socket = fakeSocket();
      object.webSocketClose(socket as unknown as WebSocket, code, reason);
      expect(socket.close).toHaveBeenCalledExactlyOnceWith(...echoed);
    },
  );
});
