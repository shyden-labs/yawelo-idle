// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import {
  initialState,
  UNFOLD_FLAGS,
  view,
  wallMs,
  type UnfoldFlag,
  type View,
} from '@yawelo-idle/core';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import Unfolding from '../src/Unfolding.svelte';
import { t } from '../src/i18n/catalogue';
import { playCourse, readPack } from '../src/play-course';
import { beatOf } from '../src/unfold-beats';

/**
 * The unfolding screen (#130 AC2, AC3; spec §4.1, DN7, DN8): each tab shows
 * only once its flag is on, with its beat, and no layer shows more than 3
 * currencies. The flags' own conditions are core's, tested at the state
 * just before and just after each one (packages/core/test/unfold.test.ts);
 * here each flag is turned on alone in a new game's view.
 */

const PACK = readPack(enId);
const COURSE = playCourse(PACK);
const START = wallMs(0);
const NEW_GAME = view(COURSE, initialState(START, 1), START);

/** The flags that bring a tab: Listen is the first screen itself. */
const TABS = UNFOLD_FLAGS.filter(
  (flag): flag is Exclude<UnfoldFlag, 'listen'> => flag !== 'listen',
);

const withOn = (...flags: readonly UnfoldFlag[]): View => ({
  ...NEW_GAME,
  unfold: {
    ...NEW_GAME.unfold,
    ...Object.fromEntries(flags.map((flag) => [flag, true])),
  },
});

let mounted: ReturnType<typeof mount> | undefined;

const render = (shown: View): HTMLElement => {
  const root = document.createElement('div');
  document.body.append(root);
  mounted = mount(Unfolding, {
    target: root,
    props: { view: shown, pack: PACK, locale: 'en', notation: 'short' },
  });
  flushSync();
  return root;
};

const tab = (root: HTMLElement, flag: UnfoldFlag): Element | null =>
  root.querySelector(`[data-unfold="${flag}"]`);

const currencies = (root: HTMLElement): string[] =>
  [...root.querySelectorAll('[data-currency]')].map(
    (each) => each.getAttribute('data-currency') ?? '',
  );

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

describe('a new game', () => {
  it('shows no tab and Understanding as its one currency', () => {
    const root = render(NEW_GAME);
    expect(root.querySelectorAll('[data-unfold]')).toHaveLength(0);
    expect(currencies(root)).toEqual(['understanding']);
    expect(root.textContent).toContain(t('en', 'play.understanding'));
  });
});

describe('each tab, before and after its flag', () => {
  it.each(TABS)('%s is absent before its flag', (flag) => {
    const root = render(NEW_GAME);
    expect(tab(root, flag)).toBeNull();
  });

  it.each(TABS)('%s shows its name and its beat once on', (flag) => {
    const root = render(withOn(flag));
    const shown = tab(root, flag);
    expect(shown?.querySelector('h2')?.textContent.trim()).toBe(
      t('en', `tab.${flag}`),
    );
    const beat = shown?.querySelector('[data-beat]');
    expect(beat?.getAttribute('data-beat')).toBe(beatOf(PACK, flag).id);
    expect(beat?.textContent.trim()).toBe(beatOf(PACK, flag).text);
    expect(beat?.getAttribute('lang')).toBe(PACK.sourceLang);
    expect(root.querySelectorAll('[data-unfold]')).toHaveLength(1);
  });
});

describe('the currencies shown', () => {
  it('add Insight once Upgrades unfold', () => {
    expect(currencies(render(withOn('upgrades')))).toEqual([
      'understanding',
      'insight',
    ]);
  });

  it.each(TABS)('are at most 3 with %s on', (flag) => {
    expect(currencies(render(withOn(flag))).length).toBeLessThanOrEqual(3);
  });

  it('are at most 3 with every flag on', () => {
    expect(
      currencies(render(withOn(...UNFOLD_FLAGS))).length,
    ).toBeLessThanOrEqual(3);
  });
});
