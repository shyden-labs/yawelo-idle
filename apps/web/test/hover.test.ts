import { describe, expect, it } from 'vitest';
import { leafRules, readCss, stylesheets } from './built-css';

/**
 * Nothing is reachable only by hover (#323 AC8). A phone has no hover, so a
 * `:hover` rule may change decoration only: one that shows, hides or resizes
 * something is refused by name. A `:hover` the rule reader could not place
 * in a rule's selector is refused too, never skipped.
 */

const LAYOUT = [
  'display',
  'visibility',
  'content',
  'height',
  'width',
  'pointer-events',
];

const hoverCount = (text: string): number => text.split(':hover').length - 1;

/** The stylesheet with each `@media` prelude removed: `(hover:hover)` is no rule. */
const withoutMediaPreludes = (css: string): string =>
  css.replace(/@media[^{]*\{/g, '{');

describe('the game’s built CSS (#323 AC8)', () => {
  it('changes no layout on hover', () => {
    const refused = stylesheets().flatMap((path) =>
      leafRules(readCss(path))
        .filter((rule) => rule.selector.includes(':hover'))
        .flatMap((rule) =>
          LAYOUT.filter((property) => rule.declarations.has(property)).map(
            (property) => `${path}: ${rule.selector} sets ${property}`,
          ),
        ),
    );
    expect(refused).toEqual([]);
  });

  it('reads every :hover as part of a rule', () => {
    const unread = stylesheets().filter((path) => {
      const css = withoutMediaPreludes(readCss(path));
      const read = leafRules(css).reduce(
        (sum, rule) => sum + hoverCount(rule.selector),
        0,
      );
      return hoverCount(css) !== read;
    });
    expect(unread).toEqual([]);
  });
});
