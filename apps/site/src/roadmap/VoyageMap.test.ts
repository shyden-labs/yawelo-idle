// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { PublicItem, PublicSnapshot } from '@yawelo-idle/progress';
import { COPY } from '../copy';
import type { Locale } from '../i18n';
import { FEATURES } from './features';
import { expectedSeason } from './season';
import { estimates } from './summary';
import VoyageMap from './VoyageMap.svelte';
import { updatedLine } from './updated';
import { REOPEN_FIRST_MS, REOPEN_MAX_MS, reopenDelay } from './reopen';
import { fill } from './voyage';

/**
 * The voyage map page (#1068, spec §4 and §7), mounted in jsdom the #806
 * way with `fetch` and the live socket stood in: nine island buttons named
 * and stated from the snapshot, one progress bar, the expected season and
 * its note (hidden with no forecast), one island panel open at a time, and
 * a newer socket snapshot drawn when it comes.
 */
const item = (over: Partial<PublicItem> & { number: number }): PublicItem => ({
  epic: false,
  milestone: null,
  state: 'OPEN',
  closedAt: null,
  estimate: 3,
  parent: null,
  publicTitle: null,
  publicSummary: null,
  waiting: false,
  ...over,
});

const NAMES = [
  'Shipyard',
  'The engine',
  'First words',
  'First playable',
  'Saves and sync',
  'Fair play',
  'The wider world',
  'Desktop and phone apps',
  'Into the stores',
];

/** Epics 100–108 for M0–M8; M0 done (2 of 2), M1 under way, the rest 0 of 1. */
function board(closedInM1 = 1): PublicItem[] {
  const epics = NAMES.map((name, milestone) =>
    item({ number: 100 + milestone, epic: true, milestone, publicTitle: name }),
  );
  const m0 = [200, 201].map((number) =>
    item({ number, parent: 100, state: 'CLOSED' }),
  );
  const m1 = [0, 1, 2, 3].map((n) =>
    item({
      number: 210 + n,
      parent: 101,
      state: n < closedInM1 ? 'CLOSED' : 'OPEN',
    }),
  );
  const rest = [2, 3, 4, 5, 6, 7, 8].map((m) =>
    item({ number: 300 + m, parent: 100 + m }),
  );
  return [...epics, ...m0, ...m1, ...rest];
}

const snapshot = (
  over: Partial<PublicSnapshot> = {},
  pace = [1, 2, 0, 1, 3, 0, 1],
): PublicSnapshot => ({
  version: 1,
  items: board(),
  progress: {
    tickets: { closed: 3, total: 13, pace },
    effort: {
      available: true,
      openPoints: 30,
      assumedClosed: 0,
      scoredMean: 3,
      pace: pace.map((n) => n * 3),
    },
  },
  readAt: '2026-11-22T04:00:00.000Z',
  ...over,
});

const fetchStub = vi.fn<typeof fetch>();
let mounted: ReturnType<typeof mount> | undefined;

/**
 * The page as the site Worker sends it (#1104 AC1): the held snapshot written
 * into the roadmap page's HTML, in the element the map reads on mount.
 */
const carry = (text: string): void => {
  const element = document.createElement('script');
  element.type = 'application/json';
  element.id = 'roadmap-snapshot';
  element.textContent = text;
  document.body.append(element);
};
const serve = (body: PublicSnapshot): void => {
  carry(JSON.stringify(body));
};

/** The lines the page showed before #1104, which no visitor may see now. */
const LOADING_LINE = 'Reading the board…';
const FAILED_LINE = 'The roadmap could not be read just now.';

const view = (locale: Locale = 'en'): HTMLElement => {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(VoyageMap, { target, props: { locale } });
  flushSync();
  return target;
};

/** Lets the stood-in fetch settle, then Svelte draw what it set. */
const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
};

const islands = (root: HTMLElement): HTMLButtonElement[] => [
  ...root.querySelectorAll<HTMLButtonElement>('button[data-island]'),
];

const press = (root: HTMLElement, milestone: number): void => {
  root
    .querySelector<HTMLButtonElement>(
      `button[data-island="${String(milestone)}"]`,
    )
    ?.click();
  flushSync();
};

const panels = (root: HTMLElement): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>('[data-island-panel]'),
];

/** The live socket stood in (#829): it records itself and is driven by hand. */
class FakeSocket extends EventTarget {
  static opened: FakeSocket[] = [];
  readonly url: string;
  constructor(url: string) {
    super();
    this.url = url;
    FakeSocket.opened.push(this);
  }
  close(): void {
    // As a browser's socket does, closing it fires its close event. The map
    // closes it while being torn down, when Svelte takes no flush (#1303).
    this.dispatchEvent(new Event('close'));
  }
  /** The connection drops, as the server or the network ends it. */
  drop(): void {
    this.dispatchEvent(new Event('close'));
    flushSync();
  }
  /** The connection opens. */
  open(): void {
    this.dispatchEvent(new Event('open'));
  }
  push(body: PublicSnapshot): void {
    this.dispatchEvent(
      new MessageEvent('message', { data: JSON.stringify(body) }),
    );
    flushSync();
  }
}

// The first mount in a test worker pays Svelte's and jsdom's one-time set-up
// (over 1 s once under the full parallel suite, PR #849's unit run), and the
// first drawing of a board pays its own (#1508: warmed with no board, the
// first test's body still took 64 to 121 ms alone, the others about 20, and
// ran past 1 s once under a full run). So it draws a whole board, once, while
// the file is collected, where no 1 s limit runs (as #1499 does). A throw
// here fails the file by name; nothing is skipped silently.
const warmUp = (): void => {
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
  vi.stubGlobal('WebSocket', FakeSocket);
  serve(snapshot());
  const target = document.createElement('div');
  document.body.append(target);
  const warm = mount(VoyageMap, { target, props: { locale: 'en' } });
  flushSync();
  void unmount(warm);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
};

warmUp();

beforeEach(() => {
  FakeSocket.opened = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  fetchStub.mockReset();
  vi.stubGlobal('fetch', fetchStub);
});

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const en = COPY.en.map;

describe('the voyage map page (#1068)', () => {
  it('draws the board the page carries at once, and asks the network for nothing (#1104 AC1)', () => {
    serve(snapshot());
    const root = view();
    expect({
      islands: islands(root).length,
      updated: root.querySelector('[data-updated]')?.textContent,
      fetched: fetchStub.mock.calls.length,
    }).toEqual({
      islands: 9,
      updated: updatedLine('2026-11-22T04:00:00.000Z', en.lastUpdated, 'en'),
      fetched: 0,
    });
  });

  it('with no board in the page, shows no islands and no loading or failure line (#1104 AC2)', () => {
    const root = view();
    expect({
      islands: islands(root).length,
      loading: root.textContent.includes(LOADING_LINE),
      failed: root.textContent.includes(FAILED_LINE),
      alerts: root.querySelectorAll('[role="alert"]').length,
    }).toEqual({ islands: 0, loading: false, failed: false, alerts: 0 });
  });

  it('draws the first board the live socket brings when the page carried none (#1104 AC1)', () => {
    const root = view();
    FakeSocket.opened[0]?.push(snapshot());
    expect(islands(root)).toHaveLength(9);
  });

  it('shows nothing and says nothing when the carried board is not readable, then draws the socket’s (#1104 AC2)', () => {
    carry('{not json');
    const root = view();
    const before = {
      islands: islands(root).length,
      text: root.textContent.includes(FAILED_LINE),
      alerts: root.querySelectorAll('[role="alert"]').length,
    };
    FakeSocket.opened[0]?.push(snapshot());
    expect({ before, after: islands(root).length }).toEqual({
      before: { islands: 0, text: false, alerts: 0 },
      after: 9,
    });
  });

  it('keeps the carried board and its last-updated line as they were when the live socket drops (#1104 AC2)', () => {
    serve(snapshot());
    const root = view();
    FakeSocket.opened[0]?.drop();
    expect({
      islands: islands(root).length,
      updated: root.querySelector('[data-updated]')?.textContent,
      alerts: root.querySelectorAll('[role="alert"]').length,
    }).toEqual({
      islands: 9,
      updated: updatedLine('2026-11-22T04:00:00.000Z', en.lastUpdated, 'en'),
      alerts: 0,
    });
  });

  it('draws nine island buttons in milestone order, each named with its state', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    expect(islands(root).map((b) => b.getAttribute('aria-label'))).toEqual([
      `Shipyard, ${en.done}`,
      `The engine, ${fill(en.underWay, { percent: 25 })}`,
      ...NAMES.slice(2).map((name) => `${name}, ${en.notStarted}`),
    ]);
  });

  it('hides the drawing itself from screen readers, with the map named', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    expect(root.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(
      root.querySelector('[data-voyage]')?.getAttribute('aria-label'),
    ).toBe(en.label);
  });

  it('shows one progress bar with the all-in-scope figure, labelled in words', async () => {
    const body = snapshot();
    serve(body);
    const root = view();
    await settle();
    const { percent } = estimates(
      body.progress,
      body.readAt.slice(0, 10),
    ).tickets;
    const bars = root.querySelectorAll('progress');
    expect(bars).toHaveLength(1);
    expect(bars[0]?.getAttribute('value')).toBe(String(percent));
    expect(bars[0]?.getAttribute('max')).toBe('100');
    expect(root.querySelector('[data-bar-label]')?.textContent.trim()).toBe(
      fill(en.bar, { percent }),
    );
  });

  it('shows the expected season from the later forecast, with its note', async () => {
    const body = snapshot();
    serve(body);
    const root = view();
    await settle();
    const season = expectedSeason(
      estimates(body.progress, body.readAt.slice(0, 10)),
    );
    expect(season, 'the fixture has both forecasts').not.toBeNull();
    const line = season?.half === 1 ? en.season1 : en.season2;
    expect(root.querySelector('[data-season]')?.textContent.trim()).toBe(
      fill(line, { year: season?.year ?? 0 }),
    );
    expect(root.querySelector('[data-season-note]')?.textContent.trim()).toBe(
      en.seasonNote,
    );
  });

  it('shows the first half when the later forecast falls in it', async () => {
    const base = snapshot();
    const body = {
      ...base,
      progress: {
        ...base.progress,
        tickets: { ...base.progress.tickets, total: 200 },
      },
    };
    serve(body);
    const root = view();
    await settle();
    const season = expectedSeason(
      estimates(body.progress, body.readAt.slice(0, 10)),
    );
    expect(season?.half, 'the fixture lands in a first half').toBe(1);
    expect(root.querySelector('[data-season]')?.textContent.trim()).toBe(
      fill(en.season1, { year: season?.year ?? 0 }),
    );
  });

  it('draws only the stages the board has, when an epic is missing', async () => {
    serve(
      snapshot({
        items: board().filter((i) => i.number !== 108 && i.parent !== 108),
      }),
    );
    const root = view();
    await settle();
    expect(islands(root)).toHaveLength(8);
  });

  it('hides the season and its note with no forecast', async () => {
    serve(snapshot({}, [0, 0, 0, 0, 0, 0, 0]));
    const root = view();
    await settle();
    expect(root.querySelector('[data-season]')).toBeNull();
    expect(root.querySelector('[data-season-note]')).toBeNull();
  });

  it.each([
    ['the summary heading', COPY.en.voyage.summary.heading],
    ['the live line', COPY.en.voyage.live],
    ['the recently-shipped list', COPY.en.voyage.summary.shipped],
    ['the waiting-on-decisions list', COPY.en.voyage.summary.waiting],
    ['the built list', COPY.en.voyage.built],
    ['the left list', COPY.en.voyage.left],
  ])('shows none of the old page: %s', async (_what, gone) => {
    serve(snapshot());
    const root = view();
    await settle();
    expect(root.textContent).not.toContain(gone);
  });

  it('opens an island’s panel with its name, state and features', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 3);
    const [panel] = panels(root);
    expect(panels(root)).toHaveLength(1);
    expect(panel?.querySelector('h2')?.textContent.trim()).toBe(
      'First playable',
    );
    expect(panel?.textContent).toContain(en.notStarted);
    expect(panel?.textContent).toContain(en.brings);
    expect(
      [...(panel?.querySelectorAll('li') ?? [])].map((li) =>
        li.textContent.trim(),
      ),
    ).toEqual(FEATURES.en[3]);
    expect(
      root
        .querySelector('button[data-island="3"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('keeps one panel open at a time', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 3);
    press(root, 5);
    expect(
      panels(root).map((p) => p.querySelector('h2')?.textContent.trim()),
    ).toEqual(['Fair play']);
  });

  it('closes the panel when its island is pressed again', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 3);
    press(root, 3);
    expect(panels(root)).toEqual([]);
  });

  it('closes the panel with its close button', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 2);
    const close =
      panels(root)[0]?.querySelector<HTMLButtonElement>('button[data-close]');
    expect(close?.textContent.trim()).toBe(en.close);
    close?.click();
    flushSync();
    expect(panels(root)).toEqual([]);
  });

  it('closes the panel with Escape', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 2);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    flushSync();
    expect(panels(root)).toEqual([]);
  });

  it('keeps the panel open when another key is pressed', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    press(root, 2);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    );
    flushSync();
    expect(panels(root)).toHaveLength(1);
  });

  it('draws a newer snapshot from the live socket', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    const [socket] = FakeSocket.opened;
    socket?.push(
      snapshot({
        version: 2,
        items: board(3),
        readAt: '2026-11-22T05:00:00.000Z',
      }),
    );
    expect(islands(root)[1]?.getAttribute('aria-label')).toBe(
      `The engine, ${fill(en.underWay, { percent: 75 })}`,
    );
    expect(root.querySelector('[data-updated]')?.textContent).toBe(
      updatedLine('2026-11-22T05:00:00.000Z', en.lastUpdated, 'en'),
    );
  });

  it('says when the board it shows was last updated (#1074)', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    expect(root.querySelector('[data-updated]')?.textContent).toBe(
      updatedLine('2026-11-22T04:00:00.000Z', en.lastUpdated, 'en'),
    );
  });

  // The Worker marks a board whose refresh failed (`readFailed`, #1074 AC5);
  // Shyden, 2026-11-23: "just show what we have and when it was last
  // updated". The page draws that board as any other, with no failure words.
  it('shows a board whose refresh failed like any other, never saying the read failed (#1074)', async () => {
    serve({ ...snapshot(), stale: false, readFailed: true } as PublicSnapshot);
    const root = view();
    await settle();
    const [socket] = FakeSocket.opened;
    socket?.push({
      ...snapshot({ version: 2, readAt: '2026-11-22T05:00:00.000Z' }),
      stale: false,
      readFailed: true,
    } as PublicSnapshot);
    expect({
      islands: islands(root).length,
      updated: root.querySelector('[data-updated]')?.textContent,
      failed: root.textContent.includes(FAILED_LINE),
      loading: root.textContent.includes(LOADING_LINE),
    }).toEqual({
      islands: 9,
      updated: updatedLine('2026-11-22T05:00:00.000Z', en.lastUpdated, 'en'),
      failed: false,
      loading: false,
    });
  });

  it('keeps what it drew when the live socket brings a snapshot no newer', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    const [socket] = FakeSocket.opened;
    socket?.push(snapshot({ version: 1, items: board(3) }));
    expect(islands(root)[1]?.getAttribute('aria-label')).toBe(
      `The engine, ${fill(en.underWay, { percent: 25 })}`,
    );
  });

  it('notes on the Indonesian page that island names stay English', async () => {
    serve(snapshot());
    const root = view('id');
    await settle();
    expect(
      root.querySelector('[data-island-names-note]')?.textContent.trim(),
    ).toBe(COPY.id.map.islandNamesNote);
    expect(islands(root)[0]?.getAttribute('aria-label')).toBe(
      `Shipyard, ${COPY.id.map.done}`,
    );
  });

  it('has no island-names note on the English page', async () => {
    serve(snapshot());
    const root = view('en');
    await settle();
    expect(root.querySelector('[data-island-names-note]')).toBeNull();
  });
});

describe('a dropped live socket is reopened (#1104 AC3)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits twice as long after each failed try, from 1 s, never over 60 s', () => {
    expect(REOPEN_FIRST_MS).toBe(1_000);
    expect(REOPEN_MAX_MS).toBe(60_000);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 20].map(reopenDelay)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000, 60_000,
    ]);
  });

  it('reopens a dropped socket after the first delay, not before, and draws a newer snapshot from it', async () => {
    serve(snapshot());
    const root = view();
    await settle();
    vi.useFakeTimers();
    FakeSocket.opened[0]?.drop();
    vi.advanceTimersByTime(REOPEN_FIRST_MS - 1);
    expect(FakeSocket.opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.opened).toHaveLength(2);
    expect(FakeSocket.opened[1]?.url).toBe(FakeSocket.opened[0]?.url);
    FakeSocket.opened[1]?.push(
      snapshot({
        version: 2,
        items: board(3),
        readAt: '2026-11-22T05:00:00.000Z',
      }),
    );
    expect(root.querySelector('[data-updated]')?.textContent).toBe(
      updatedLine('2026-11-22T05:00:00.000Z', en.lastUpdated, 'en'),
    );
  });

  it('waits longer after each try that drops before it opens', async () => {
    serve(snapshot());
    view();
    await settle();
    vi.useFakeTimers();
    FakeSocket.opened[0]?.drop();
    vi.advanceTimersByTime(reopenDelay(0));
    FakeSocket.opened[1]?.drop();
    vi.advanceTimersByTime(reopenDelay(1) - 1);
    expect(FakeSocket.opened).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('starts again from the first delay once a socket has opened', async () => {
    serve(snapshot());
    view();
    await settle();
    vi.useFakeTimers();
    FakeSocket.opened[0]?.drop();
    vi.advanceTimersByTime(reopenDelay(0));
    FakeSocket.opened[1]?.drop();
    vi.advanceTimersByTime(reopenDelay(1));
    FakeSocket.opened[2]?.open();
    FakeSocket.opened[2]?.drop();
    vi.advanceTimersByTime(REOPEN_FIRST_MS);
    expect(FakeSocket.opened).toHaveLength(4);
  });

  it('opens nothing more once the page has gone', async () => {
    serve(snapshot());
    view();
    await settle();
    vi.useFakeTimers();
    if (mounted !== undefined) void unmount(mounted);
    mounted = undefined;
    vi.advanceTimersByTime(REOPEN_MAX_MS * 2);
    expect(FakeSocket.opened).toHaveLength(1);
  });
});
