import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * The Sonar scanner the sonarcloud job runs (#1504). On 2026-12-29
 * binaries.sonarsource.com answered the scan action's download with a 403
 * (sonarcloud run 52497054924) and served the same file minutes later; the
 * action's own download does not try again on a 403, and nothing kept the
 * scanner between runs. Now the zip and its signature are kept in the Actions
 * cache by scanner version, a miss downloads them through
 * scripts/try-download.ts, and every run checks the signature against
 * SonarSource's key committed in .github/sonar before putting the scanner
 * where the action looks (`tc.find('sonar-scanner-cli', <semver>,
 * 'linux-x64')`), so the action downloads nothing. The workflow is read as
 * parsed YAML, so a comment cannot stand in for a step. No step is skipped
 * (#1364's rule: a step is green only if it ran): one actions/cache step
 * restores, and saves after a successful job on a miss, and the download step
 * always runs, saying which way it went.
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
const CACHE = 'Keep the Sonar scanner download in the cache';
const DOWNLOAD = 'Download the Sonar scanner';
const VERIFY =
  "Check the Sonar scanner's signature and put it where the action looks";
const SCAN = 'Scan';
// Named by its exact tag; .github/workflows/actions.lock holds its commit (#1393).
const TAG = 'v6.1.0';
const FOLDER = '${{ runner.temp }}/sonar-scanner-download';
const KEY = 'sonar-scanner-${{ steps.scanner.outputs.version }}-linux-x64';
// SonarSource's signing key, as the scan action's own
// src/main/gpg-verification.js names it at v9.0.0.
const FINGERPRINT = '679F1EE92B19609DE816FDE81DB198F93525EC1A';
const URL =
  'https://binaries.sonarsource.com/Distribution/sonar-scanner-cli/sonar-scanner-cli-$VERSION-linux-x64.zip';

describe('the Sonar scanner in the sonarcloud job (#1504)', () => {
  it('runs version, cache, download and verify in that order, before the scan', () => {
    const order = [VERSION, CACHE, DOWNLOAD, VERIFY, SCAN].map(at);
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

  it('keeps the zip and its signature in one cache step, under a key naming the version', () => {
    const cache = step(CACHE);
    expect(cache.uses).toBe(`actions/cache@${TAG}`);
    expect(cache.id).toBe('scanner-cache');
    expect(cache.with).toEqual({ path: FOLDER, key: KEY });
  });

  it('skips no step: none of the scanner steps carries an if (#1364)', () => {
    expect(
      [VERSION, CACHE, DOWNLOAD, VERIFY, SCAN].map((n) => step(n).if),
    ).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('always runs the download step, which downloads only on a miss, each file through try-download so a failed download is tried again', () => {
    const download = step(DOWNLOAD);
    expect(download.env?.['HIT']).toBe(
      '${{ steps.scanner-cache.outputs.cache-hit }}',
    );
    const run = runOf(download);
    expect(run).toContain('if [ "$HIT" = true ]; then');
    expect(run).toContain(
      'echo "The Sonar scanner $VERSION and its signature came from the cache; nothing to download."',
    );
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
