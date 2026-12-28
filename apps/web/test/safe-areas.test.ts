import { describe, expect, it } from 'vitest';
import { type LeafRule, leafRules, readCss, stylesheets } from './built-css';

/**
 * Safe areas (#323 AC11). A `fixed` or `sticky` rule pinned to a screen edge
 * sits under a notch, a rounded corner or the home indicator unless it makes
 * room for that edge with `env(safe-area-inset-<edge>)`. Each edge it pins
 * (`top`, `right`, `bottom`, `left`, or all four by `inset`) without naming
 * that edge's inset anywhere in the rule is refused by name.
 */

const EDGES = ['top', 'right', 'bottom', 'left'] as const;

const pinned = (rule: LeafRule): boolean =>
  /^(?:fixed|sticky)\b/.test(rule.declarations.get('position') ?? '');

const pinnedEdges = (rule: LeafRule): string[] =>
  rule.declarations.has('inset')
    ? [...EDGES]
    : EDGES.filter((edge) => rule.declarations.has(edge));

const insetNamed = (rule: LeafRule, edge: string): boolean =>
  [...rule.declarations.values()].some((value) =>
    value.includes(`env(safe-area-inset-${edge}`),
  );

describe('the game’s built CSS (#323 AC11)', () => {
  it('pads every pinned edge with its safe-area inset', () => {
    const refused = stylesheets().flatMap((path) =>
      leafRules(readCss(path))
        .filter(pinned)
        .flatMap((rule) =>
          pinnedEdges(rule)
            .filter((edge) => !insetNamed(rule, edge))
            .map(
              (edge) =>
                `${path}: ${rule.selector} pins ${edge} without env(safe-area-inset-${edge})`,
            ),
        ),
    );
    expect(refused).toEqual([]);
  });
});
