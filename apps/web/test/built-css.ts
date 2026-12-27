import { readdirSync, readFileSync } from 'node:fs';

/**
 * The game's built stylesheets (#323), read from disk after `npm run test`
 * builds the game, with CSS comments removed so a commented-out rule can
 * neither pass nor fail a guard.
 */

const DIST = new URL(
  '../.cloudflare/output/v1/workers/default/assets/play/',
  import.meta.url,
);

/** Each built stylesheet's path, relative to the game's assets. */
export const stylesheets = (): string[] =>
  readdirSync(DIST, { recursive: true, encoding: 'utf8' }).filter((path) =>
    path.endsWith('.css'),
  );

/** A stylesheet's text with its comments removed. */
export const readCss = (path: string): string =>
  readFileSync(new URL(path, DIST), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** A style rule with no rule nested inside it: its selector and declarations. */
export interface LeafRule {
  readonly selector: string;
  readonly declarations: ReadonlyMap<string, string>;
}

const declarationsOf = (body: string): Map<string, string> =>
  new Map(
    body
      .split(';')
      .map((declaration) => declaration.split(':'))
      .filter((parts) => parts.length > 1)
      .map(([property = '', ...value]) => [
        property.trim().toLowerCase(),
        value.join(':').trim(),
      ]),
  );

/**
 * Every innermost `selector { declarations }` block, so a rule inside a
 * `@media` or `@supports` block is read as itself. At-rule preludes such as
 * `@font-face` are kept as their selector, and a statement such as
 * `@charset "UTF-8";` before a rule is left out of its selector.
 */
export const leafRules = (css: string): LeafRule[] =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? '').split(';').at(-1)?.trim() ?? '',
    declarations: declarationsOf(match[2] ?? ''),
  }));
