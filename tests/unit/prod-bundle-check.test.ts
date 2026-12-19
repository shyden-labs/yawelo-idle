import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  DEV_MARKERS,
  prodBundleProblems,
} from '../../scripts/prod-bundle-check.ts';

/**
 * #425 AC9: CI dry-runs the production site Worker against its own config
 * and refuses a bundle that did not build, does not bind the Roadmap Durable
 * Object, or names a dev resource. OUTPUT is cf 1.2.0's real
 * `deploy --prebuilt --mode prod --dry-run` output in apps/site, captured
 * 2026-12-19 (the assets line's folder shortened).
 */
const OUTPUT = [
  '●  Dry run: no traffic changes. A real deploy would replace any active traffic split with a 100% rollout to the new version.',
  '├  Deploy',
  '│  ✨ Read 18 files from the assets directory apps/site/.cloudflare/output/v1/workers/default/assets',
  '│  Total Upload: 56.58 KiB / gzip: 19.02 KiB',
  '│  Your Worker has access to the following bindings:',
  '│  Binding                                                             Resource                     ',
  '│  env.ROADMAP (Roadmap, defined in yawelo-idle-site)                  Durable Object               ',
  '│  env.ASSETS                                                          Assets                       ',
  '│  env.CF_VERSION_METADATA                                             Worker Version Metadata      ',
  '│  env.ROADMAP_APP_ID ("5294556")                                      Environment Variable         ',
  '│',
  '│  --dry-run: exiting now.',
].join('\n');
const BUNDLE = 'export default { fetch() { return new Response("ok"); } };';

describe('the production bundle check (#425 AC9)', () => {
  it('passes the real dry-run of the production config', () => {
    expect(prodBundleProblems(OUTPUT, BUNDLE)).toEqual([]);
  });

  it('refuses a dry-run that did not finish building', () => {
    const output = OUTPUT.replace('--dry-run: exiting now.', '');
    expect(prodBundleProblems(output, BUNDLE)).toEqual([
      'the dry-run did not finish: no "--dry-run: exiting now." line',
    ]);
  });

  it('refuses a bundle that does not bind the Roadmap Durable Object', () => {
    const output = OUTPUT.replace(/^│ {2}env\.ROADMAP \(Roadmap,.*$/m, '');
    expect(prodBundleProblems(output, BUNDLE)).toEqual([
      'no Durable Object binding env.ROADMAP (Roadmap)',
    ]);
  });

  it('refuses a missing bundle', () => {
    expect(prodBundleProblems(OUTPUT, undefined)).toEqual([
      'no bundle was written',
    ]);
  });

  it.each(DEV_MARKERS.map((marker) => [marker]))(
    'refuses the dev marker %s in the bindings',
    (marker) => {
      const output = `${OUTPUT}\nenv.X ("${marker}")  Environment Variable`;
      expect(prodBundleProblems(output, BUNDLE)).toEqual([
        `the dry-run output names a dev resource: ${marker}`,
      ]);
    },
  );

  it.each(DEV_MARKERS.map((marker) => [marker]))(
    'refuses the dev marker %s in the bundle',
    (marker) => {
      expect(prodBundleProblems(OUTPUT, `${BUNDLE}"${marker}"`)).toEqual([
        `the bundle names a dev resource: ${marker}`,
      ]);
    },
  );

  it('names every dev resource the dev site config uses', () => {
    expect(DEV_MARKERS).toEqual([
      'yawelo-idle-site-dev',
      'yawelo-idle-web-dev',
      'dev.yaweloidle.com',
      'dev-api.yaweloidle.com',
      'workers.dev',
      'DOOR_REQUIRED',
    ]);
  });
});

interface Step {
  name?: string;
  if?: string;
  run?: unknown;
  'timeout-minutes'?: unknown;
}
const browsers = (): Step[] =>
  (
    parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
      jobs: Record<string, { steps?: Step[] }>;
    }
  ).jobs['browsers']?.steps ?? [];
const STEP =
  'Production bundle (cf deploy --dry-run against the production config)';

describe('CI runs the production bundle check (#425 AC9)', () => {
  it('runs it in the browsers job, after the production site is built and tested', () => {
    const names = browsers().map((s) => s.name);
    const site = names.findIndex((n) =>
      n?.startsWith('Production site in light and dark'),
    );
    expect(site).toBeGreaterThan(-1);
    expect(names[site + 1]).toBe(STEP);
  });

  it('runs the check script with a one-minute limit, skipped only on docs-only', () => {
    const step = browsers().find((s) => s.name === STEP);
    expect(step?.run).toBe('npm run check:prod-bundle');
    expect(step?.['timeout-minutes']).toBe(1);
    expect(step?.if).toBe("${{ steps.classify.outputs.scope != 'docs-only' }}");
  });

  it('has the check script in package.json', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['check:prod-bundle']).toBe(
      'node scripts/prod-bundle-check.ts',
    );
  });
});
