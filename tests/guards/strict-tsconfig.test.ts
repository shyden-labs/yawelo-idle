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

  it.each(TSCONFIGS)(
    '%s turns every strict option on and checks library types',
    (file) => {
      const options = effectiveOptions(file);
      const off = ON.filter((name) => options[name] !== true);
      expect(off).toEqual([]);
      expect(options.skipLibCheck).not.toBe(true);
    },
  );
});
