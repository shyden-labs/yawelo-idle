import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { COVERAGE_EXCLUDE } from '../../scripts/coverage-config.ts';

/**
 * #1452 (Shyden, 2026-12-28: "Leave them out"): the files only Playwright
 * runs leave coverage, as the harness test files did (#863), because no
 * measured suite runs them and each journey line counted as untested. A file
 * in these places that a measured suite imports still counts (AC2).
 */
describe('the files only Playwright runs leave coverage (#1452)', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(ts|js|mjs)$/.test(file))
      .map((file) => `${dir}/${file}`);
  const playwrightFiles = [
    ...[
      'tests/web',
      'tests/site',
      'tests/prod-site',
      'tests/engines',
      'tests/desktop',
    ].flatMap(sources),
    // The desktop shell's preload runs only inside Electron, which only the
    // desktop suite starts (#256). Its main process is unit tested.
    'apps/desktop/src/preload.cts',
    ...readdirSync('.').filter((file) =>
      /^playwright\..+\.config\.ts$/.test(file),
    ),
  ].sort();
  // The unit suite imports these (desktop-targets, web-e2e-harness,
  // cross-engine-harness and the desktop main-process tests), so they run and
  // count.
  const RUN_BY_UNIT = [
    'apps/desktop/src/main.ts',
    'playwright.engines.config.ts',
    'playwright.prod-site.config.ts',
    'playwright.web.config.ts',
    'tests/site/e2e-config.ts',
  ];
  const excluded = (file: string) =>
    COVERAGE_EXCLUDE.some((glob) => matchesGlob(file, glob));

  it('finds the files it judges (positive control)', () => {
    expect(playwrightFiles.length).toBeGreaterThan(RUN_BY_UNIT.length);
  });

  it.each(playwrightFiles.filter((file) => !RUN_BY_UNIT.includes(file)))(
    'leaves out %s, which only Playwright runs',
    (file) => {
      expect(excluded(file)).toBe(true);
    },
  );

  it.each(RUN_BY_UNIT)('keeps %s, which the unit suite imports', (file) => {
    expect(excluded(file)).toBe(false);
  });

  it.each([
    'packages/core/src/index.ts',
    'tests/desktop-targets.ts',
    'apps/desktop/src/origin.ts',
  ])('keeps %s, code a measured suite runs', (file) => {
    expect(excluded(file)).toBe(false);
  });
});
