import { globSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * #1471 AC4: every TypeScript project in the repo type-checks with the
 * template's strict compiler options (repo-template docs/adopting.md, "The
 * type checker's strictness"). The lint rules assume them: without
 * noUncheckedIndexedAccess, no-unnecessary-condition calls a real guard on an
 * index lookup unnecessary.
 *
 * Each tsconfig is read the way tsc reads it, `extends` and comments
 * included, so the options checked are the ones the compiler ends up with.
 */
const ROOT = join(import.meta.dirname, '../..');

const TSCONFIGS = globSync('**/tsconfig*.json', {
  cwd: ROOT,
  exclude: (path) =>
    path === 'node_modules' ||
    path.endsWith('/node_modules') ||
    path.startsWith('.') ||
    path.includes('/.'),
}).sort();

const ON = [
  'strict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noImplicitOverride',
  'noImplicitReturns',
  'noFallthroughCasesInSwitch',
  'noUnusedLocals',
  'noUnusedParameters',
] as const;

/**
 * The only projects that skip library type checks, each with its reason.
 * `@cloudflare/config`'s published declarations name Workers types they do
 * not import (63 errors, measured 2026-12-31), in every project that loads
 * a `cloudflare.config.ts`: upstream, #1477. apps/site's Astro project keeps
 * the skip Astro's own preset ships (Shyden's Q18 ruling on #1471). The
 * roadmap's Node harness declares Node's web globals beside the Workers' ones
 * (95 duplicate declarations) until #1476 moves it to Cloudflare's own runner;
 * the report tables' harness (#855) does the same (94), until #1471 AC4.
 */
const SKIPS_LIBRARY_CHECKS: Readonly<Record<string, string>> = {
  'tsconfig.node.json': '#1477: @cloudflare/config declarations',
  'apps/door/tsconfig.node.json': '#1477: @cloudflare/config declarations',
  'apps/sync-worker/tsconfig.node.json':
    '#1477: @cloudflare/config declarations',
  'apps/web/tsconfig.app.json': '#1477: @cloudflare/config declarations',
  'apps/site/tsconfig.json': "Q18 on #1471: Astro's own preset",
  'apps/site/test/roadmap/tsconfig.json':
    "#1476: a Node harness typed as the Worker loads Node's and Workers' globals",
  'apps/site/test/reports/tsconfig.json':
    "#1471 AC4: the report tables' Node harness, as roadmap's, until it moves to Cloudflare's runner",
};

function effectiveOptions(file: string): ts.CompilerOptions {
  const path = join(ROOT, file);
  const read = ts.readConfigFile(path, (p) => ts.sys.readFile(p));
  if (read.error) {
    throw new Error(
      ts.flattenDiagnosticMessageText(read.error.messageText, '\n'),
    );
  }
  return ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(path))
    .options;
}

describe('strict compiler options (#1471)', () => {
  it('finds every tsconfig in the repo', () => {
    expect(TSCONFIGS).toContain('tsconfig.json');
    expect(TSCONFIGS).toContain('packages/core/tsconfig.json');
    expect(TSCONFIGS).toContain('apps/web/tsconfig.json');
  });

  it.each(Object.keys(SKIPS_LIBRARY_CHECKS))(
    '%s, allowed to skip library checks, is a tsconfig in the repo',
    (file) => {
      expect(TSCONFIGS).toContain(file);
    },
  );

  it.each(TSCONFIGS)('%s turns every strict option on', (file) => {
    const options = effectiveOptions(file);
    const off = ON.filter((name) => options[name] !== true);
    expect(off).toEqual([]);
  });

  it.each(TSCONFIGS)(
    '%s skips library checks only where a reason is named',
    (file) => {
      expect(effectiveOptions(file).skipLibCheck === true).toBe(
        file in SKIPS_LIBRARY_CHECKS,
      );
    },
  );
});
