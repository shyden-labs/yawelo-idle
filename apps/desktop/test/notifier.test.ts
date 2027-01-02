import { describe, expect, it } from 'vitest';
import {
  createNotifier,
  MAX_TIMER_MS,
  type NotifierHost,
} from '../src/notifier.ts';

/**
 * apps/desktop/src/notifier.ts (#257): the desktop shell shows the local
 * notifications the game schedules, at their time, one per id. Whether the
 * player opted in, and the one-a-day rule, are the game's (#264, DN17).
 */

interface Timer {
  readonly run: () => void;
  readonly at: number;
  cleared: boolean;
}

/** A clock and timers the test moves by hand. */
function fakeHost(options: { supported?: boolean; now?: number } = {}) {
  let now = options.now ?? 1_000;
  const timers: Timer[] = [];
  const delays: number[] = [];
  let clears = 0;
  const shown: { title: string; body: string }[] = [];
  const host: NotifierHost = {
    now: () => now,
    setTimer(run, ms) {
      delays.push(ms);
      const timer: Timer = { run, at: now + ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) {
      clears += 1;
      (timer as Timer).cleared = true;
    },
    show: ({ title, body }) => shown.push({ title, body }),
    supported: () => options.supported ?? true,
  };
  /** Moves the clock to `to`, running each live timer that falls due. */
  const advanceTo = (to: number) => {
    for (;;) {
      const due = timers
        .filter((t) => !t.cleared && t.at <= to)
        .sort((a, b) => a.at - b.at)[0];
      if (due === undefined) break;
      due.cleared = true;
      now = due.at;
      due.run();
    }
    now = to;
  };
  const live = () => timers.filter((t) => !t.cleared);
  return { host, shown, advanceTo, live, delays, clears: () => clears };
}

const note = (id: string, atMs: number, title = `title ${id}`) => ({
  id,
  title,
  body: `body ${id}`,
  atMs,
});

describe('the desktop notifier (#257)', () => {
  it('shows a scheduled notification at its time, not before', () => {
    const { host, shown, advanceTo } = fakeHost();
    expect(createNotifier(host).schedule(note('a', 5_000))).toEqual({
      done: true,
    });
    advanceTo(4_999);
    expect(shown).toEqual([]);
    advanceTo(5_000);
    expect(shown).toEqual([{ title: 'title a', body: 'body a' }]);
  });

  it('shows a notification whose time has passed at once', () => {
    const { host, shown, advanceTo } = fakeHost({ now: 9_000 });
    createNotifier(host).schedule(note('a', 5_000));
    advanceTo(9_000);
    expect(shown).toEqual([{ title: 'title a', body: 'body a' }]);
  });

  it('shows it once, leaving no timer behind', () => {
    const { host, shown, advanceTo, live } = fakeHost();
    createNotifier(host).schedule(note('a', 2_000));
    advanceTo(1_000_000);
    expect(shown).toHaveLength(1);
    expect(live()).toEqual([]);
  });

  it('replaces an earlier notification with the same id', () => {
    const { host, shown, advanceTo, live } = fakeHost();
    const notifier = createNotifier(host);
    notifier.schedule(note('a', 2_000, 'old'));
    notifier.schedule(note('a', 3_000, 'new'));
    expect(live()).toHaveLength(1);
    advanceTo(10_000);
    expect(shown).toEqual([{ title: 'new', body: 'body a' }]);
  });

  it('keeps notifications with different ids apart', () => {
    const { host, shown, advanceTo } = fakeHost();
    const notifier = createNotifier(host);
    notifier.schedule(note('a', 3_000));
    notifier.schedule(note('b', 2_000));
    advanceTo(10_000);
    expect(shown.map((s) => s.title)).toEqual(['title b', 'title a']);
  });

  it('cancels a notification by its id, leaving the others', () => {
    const { host, shown, advanceTo, live } = fakeHost();
    const notifier = createNotifier(host);
    notifier.schedule(note('a', 2_000));
    notifier.schedule(note('b', 2_000));
    expect(notifier.cancel('a')).toEqual({ done: true });
    expect(live()).toHaveLength(1);
    advanceTo(10_000);
    expect(shown.map((s) => s.title)).toEqual(['title b']);
  });

  it('cancels an id with nothing scheduled as done', () => {
    const { host } = fakeHost();
    expect(createNotifier(host).cancel('none')).toEqual({ done: true });
  });

  it('cancelling an id after it was shown does nothing', () => {
    const { host, shown, advanceTo } = fakeHost();
    const notifier = createNotifier(host);
    notifier.schedule(note('a', 2_000));
    advanceTo(2_000);
    notifier.schedule(note('b', 5_000));
    expect(notifier.cancel('a')).toEqual({ done: true });
    advanceTo(5_000);
    expect(shown.map((s) => s.title)).toEqual(['title a', 'title b']);
  });

  it('holds a notification further off than one timer can wait, re-arming until its time', () => {
    const { host, shown, advanceTo, live } = fakeHost({ now: 0 });
    const at = MAX_TIMER_MS * 2 + 500;
    createNotifier(host).schedule(note('far', at));
    advanceTo(MAX_TIMER_MS);
    expect(shown).toEqual([]);
    expect(live()).toHaveLength(1);
    advanceTo(at - 1);
    expect(shown).toEqual([]);
    advanceTo(at);
    expect(shown).toHaveLength(1);
  });

  it('never asks a timer to wait longer than it can', () => {
    const { host, delays } = fakeHost({ now: 0 });
    createNotifier(host).schedule(note('far', MAX_TIMER_MS * 3));
    expect(delays).toEqual([MAX_TIMER_MS]);
  });

  it('waits one timer for a notification one past the longest wait, then re-arms for the rest', () => {
    const { host, delays, advanceTo } = fakeHost({ now: 0 });
    createNotifier(host).schedule(note('edge', MAX_TIMER_MS + 1));
    advanceTo(MAX_TIMER_MS);
    expect(delays).toEqual([MAX_TIMER_MS, 1]);
  });

  it('waits on one timer for a notification exactly the longest wait away', () => {
    const { host, delays, shown, advanceTo } = fakeHost({ now: 0 });
    createNotifier(host).schedule(note('edge', MAX_TIMER_MS));
    advanceTo(MAX_TIMER_MS);
    expect(delays).toEqual([MAX_TIMER_MS]);
    expect(shown).toHaveLength(1);
  });

  it('asks for no wait, never a negative one, when the time has passed', () => {
    const { host, delays } = fakeHost({ now: 9_000 });
    createNotifier(host).schedule(note('a', 5_000));
    expect(delays).toEqual([0]);
  });

  it('forgets a notification once shown, so cancelling it clears no timer', () => {
    const { host, advanceTo, clears } = fakeHost();
    const notifier = createNotifier(host);
    notifier.schedule(note('a', 2_000));
    advanceTo(2_000);
    notifier.cancel('a');
    expect(clears()).toBe(0);
  });

  it('cancels a far notification while it is re-arming', () => {
    const { host, shown, advanceTo, live } = fakeHost({ now: 0 });
    const notifier = createNotifier(host);
    notifier.schedule(note('far', MAX_TIMER_MS + 10));
    advanceTo(MAX_TIMER_MS);
    notifier.cancel('far');
    expect(live()).toEqual([]);
    advanceTo(MAX_TIMER_MS * 3);
    expect(shown).toEqual([]);
  });

  it('says why when this system shows no notifications, and schedules nothing', () => {
    const { host, live } = fakeHost({ supported: false });
    expect(createNotifier(host).schedule(note('a', 2_000))).toEqual({
      done: false,
      reason: 'this system shows no notifications',
    });
    expect(live()).toEqual([]);
  });
});
