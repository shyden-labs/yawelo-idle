import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * The Sonar scanner the sonarcloud job runs (#1504). On 2026-12-29
 * binaries.sonarsource.com answered the scan action's download with a 403
 * (sonarcloud run 52497054924) and served the same file minutes later; the
 * action's own download does not try again on a 403, and nothing kept the
 * scanner between runs. Now every run downloads the zip and its signature
 * through scripts/try-download.ts, so a failed download is tried again, and
 * checks the signature against SonarSource's key committed in .github/sonar
 * before putting the scanner where the action looks (`tc.find(
 * 'sonar-scanner-cli', <semver>, 'linux-x64')`), so the action downloads
 * nothing. This job holds SONAR_TOKEN, so it restores nothing from the
 * Actions cache (Shyden, 2026-12-29: "Drop the cache (Recommended)"; zizmor's
 * cache-poisoning audit): a restored file could otherwise run beside the
 * token before its signature is checked. The workflow is read as parsed
 * YAML, so a comment cannot stand in for a step. No step is skipped (#1364's
 * rule: a step is green only if it ran).
 */

interface Step {
  name?: string;
  id?: string;
  uses?: string;
  run?: unknown;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

const workflow = parse(
  readFileSync('.github/workflows/sonarcloud.yml', 'utf8'),
) as { jobs: Record<string, { steps: Step[] }> };
const steps = workflow.jobs['sonarcloud']?.steps ?? [];
const at = (name: string): number => steps.findIndex((s) => s.name === name);
const step = (name: string): Step => steps[at(name)] ?? {};

const VERSION = "Read the Sonar scanner's version from the scan action";
const DOWNLOAD = 'Download the Sonar scanner';
const VERIFY =
  "Check the Sonar scanner's signature and put it where the action looks";
const SCAN = 'Scan';
// SonarSource's signing key, as the scan action's own
// src/main/gpg-verification.js names it at v9.0.0.
const FINGERPRINT = '679F1EE92B19609DE816FDE81DB198F93525EC1A';
const URL =
  'https://binaries.sonarsource.com/Distribution/sonar-scanner-cli/sonar-scanner-cli-$VERSION-linux-x64.zip';

describe('the Sonar scanner in the sonarcloud job (#1504)', () => {
  it('runs version, download and verify in that order, before the scan', () => {
    const order = [VERSION, DOWNLOAD, VERIFY, SCAN].map(at);
    expect(
      order.every((i) => i >= 0),
      order.join(','),
    ).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('reads the version the scan action itself would install, from its one copy on the runner', () => {
    const version = step(VERSION);
    expect(version.id).toBe('scanner');
    const run = runOf(version);
    expect(run).toContain(
      '"$RUNNER_WORKSPACE"/../_actions/SonarSource/sonarqube-scan-action/*/',
    );
    expect(run).toContain('/^  scannerVersion:/');
    expect(run).toContain('echo "version=$version" >> "$GITHUB_OUTPUT"');
  });

  it('restores nothing from the Actions cache: no cache step, and no setup step with a cache', () => {
    expect(
      steps
        .filter((s) => s.uses?.startsWith('actions/cache'))
        .map((s) => s.uses),
    ).toEqual([]);
    expect(
      steps
        .filter((s) => s.uses?.startsWith('actions/setup-'))
        .map((s) => s.with?.['cache']),
    ).toEqual(
      steps
        .filter((s) => s.uses?.startsWith('actions/setup-'))
        .map(() => undefined),
    );
  });

  it('skips no step: none of the scanner steps carries an if (#1364)', () => {
    expect([VERSION, DOWNLOAD, VERIFY, SCAN].map((n) => step(n).if)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('downloads the zip and its signature on every run, each through try-download so a failed download is tried again', () => {
    const download = step(DOWNLOAD);
    expect(download.env?.['HIT']).toBeUndefined();
    const run = runOf(download);
    expect(run).not.toContain('came from the cache');
    expect(run).toContain(`url="${URL}"`);
    expect(run).toContain(
      'node scripts/try-download.ts "Sonar scanner" 3 120 15 curl -fsSL -o "$FOLDER/scanner.zip" "$url"',
    );
    expect(run).toContain(
      'node scripts/try-download.ts "Sonar scanner signature" 3 60 15 curl -fsSL -o "$FOLDER/scanner.zip.asc" "$url.asc"',
    );
  });

  it('checks the committed key and the signature on every run, then fills the tool cache the action reads', () => {
    const verify = step(VERIFY);
    expect(verify.if).toBeUndefined();
    const run = runOf(verify);
    expect(run).toContain(
      'gpg --show-keys --with-colons .github/sonar/sonarsource-public.key',
    );
    expect(run).toContain(FINGERPRINT);
    expect(run).toContain(
      'gpg --batch --import .github/sonar/sonarsource-public.key',
    );
    expect(run).toContain(
      'gpg --batch --verify "$FOLDER/scanner.zip.asc" "$FOLDER/scanner.zip"',
    );
    expect(run).toContain(
      'tool="$RUNNER_TOOL_CACHE/sonar-scanner-cli/${VERSION%.*}-build.${VERSION##*.}/linux-x64"',
    );
    expect(run).toContain('touch "$tool.complete"');
  });

  it('hands the scan the same version, so the action finds it and downloads nothing', () => {
    expect(step(SCAN).with?.['scannerVersion']).toBe(
      '${{ steps.scanner.outputs.version }}',
    );
  });

  it('keeps the committed key file', () => {
    expect(
      readFileSync('.github/sonar/sonarsource-public.key', 'utf8'),
    ).toMatch(/^-----BEGIN PGP PUBLIC KEY BLOCK-----\n/);
  });
});
