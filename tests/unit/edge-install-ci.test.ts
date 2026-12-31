import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { runOf } from './workflow-steps';

/**
 * The browsers job's Edge install (#1092). Edge comes from
 * packages.microsoft.com, 206 MB, and on 2026-11-23 four of 40 runs stalled
 * there at the step's 3-minute limit while the other 35 took 19–54 s. Shyden:
 * "we should cache these installs so we don't download every single time".
 * apt keeps its downloads in a folder that actions/cache holds between runs,
 * so a run downloads only what a newer Edge brings. A download that still
 * stalls is named and tried again (#1250, tests/unit/try-download.test.ts). The workflow is read as parsed YAML,
 * so a comment naming a command cannot stand in for a step.
 */

interface Step {
  name?: string;
  id?: string;
  uses?: string;
  run?: unknown;
  if?: string;
  shell?: string;
  'timeout-minutes'?: number;
  with?: Record<string, string>;
}

const ci = parse(readFileSync('.github/workflows/browsers.yml', 'utf8')) as {
  jobs: Record<string, { steps: Step[] }>;
};
const steps = ci.jobs['browsers']?.steps ?? [];
const at = (name: string): number => steps.findIndex((s) => s.name === name);
const step = (name: string): Step => steps[at(name)] ?? {};

const KEEP = "Keep apt's downloads in the Edge cache folder";
const RESTORE = 'Restore the Edge download';
const INSTALL = "Install Edge (Playwright's image lacks it)";
const VERSION = 'Read the installed Edge version and drop older downloads';
const SAVE = 'Save the Edge download for later runs';
const AUDIO =
  'Start an audio server with a silent output (PulseAudio null sink)';
// Named by its exact tag; .github/workflows/actions.lock holds its commit (#1393).
const TAG = 'v6.1.0';
// apt's lists ride in the same entry as the downloads (#1136): Playwright's
// image ships none, so Edge's own `apt-get update` would fetch them, and with
// the Ubuntu mirrors down a warm run keeps the lists it restored.
// The downloads sit under /var/cache/apt, where apt's sandbox user `_apt`
// can reach them (#1419): under /root apt warned it ran unsandboxed.
const CACHED = '/var/cache/apt/edge-debs\n/var/lib/apt/lists\n';
// A new prefix: the old `msedge-debs-` entry matched the installed version, so
// it would never be saved again with the lists in it.

describe('the Edge install in the browsers job (#1092)', () => {
  it('runs keep, restore, install, version and save in that order, before the first suite', () => {
    const order = [KEEP, RESTORE, INSTALL, VERSION, SAVE].map(at);
    expect(
      order.every((i) => i >= 0),
      order.join(','),
    ).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const firstSuite = steps.findIndex((s) =>
      runOf(s).startsWith('npm run test:'),
    );
    expect(order[4]).toBeLessThan(firstSuite);
  });

  it('points apt at the cache folder, keeps what it downloads, and removes the image rule that deletes it', () => {
    const run = runOf(step(KEEP));
    expect(run).toContain('rm -f /etc/apt/apt.conf.d/docker-clean');
    expect(run).toContain(
      'install -d -o _apt -g root -m 700 /var/cache/apt/edge-debs/partial',
    );
    expect(run).toContain('Dir::Cache::Archives "/var/cache/apt/edge-debs";');
    expect(run).toContain('Binary::apt::APT::Keep-Downloaded-Packages "true";');
    expect(run).toContain('/etc/apt/apt.conf.d/99-edge-cache');
  });

  // #1419: apt keeps its download sandbox; it is never turned off.
  it('keeps apt’s download sandbox: no folder under /root, no sandbox user override', () => {
    const yml = readFileSync('.github/workflows/browsers.yml', 'utf8');
    expect(yml).not.toContain('/root/edge-debs');
    expect(yml).not.toContain('APT::Sandbox::User');
  });

  it('restores the newest saved download, by prefix', () => {
    const s = step(RESTORE);
    expect(s.id).toBe('edge-cache');
    expect(s.uses).toBe(`actions/cache/restore@${TAG}`);
    expect(s.with?.path).toBe(CACHED);
    expect(s.with?.key).toBe('msedge-apt-${{ github.run_id }}');
    expect(s.with?.['restore-keys']).toBe('msedge-apt-');
  });

  // 23 installs in ci.yml's last 30 successful runs to 2026-11-27 took
  // 16–42 s warm and 146 s cold (run 45778515231, a new cache prefix), so a
  // try has 250 s; apt carries on a part-fetched package, so two tries cover
  // a slow mirror as well as a stalled one (#1139, #1250).
  it('tries the download twice, 250 s each and 15 s apart, inside 9 minutes', () => {
    const s = step(INSTALL);
    expect(s['timeout-minutes']).toBe(9);
    expect(runOf(s).trim()).toBe(
      'node scripts/try-download.ts Edge 2 250 15 npx --no playwright install msedge',
    );
  });

  it('keys the save on the installed version and drops older Edge downloads first', () => {
    const v = step(VERSION);
    expect(v.id).toBe('edge');
    const run = runOf(v);
    expect(run).toContain(
      "version=$(dpkg-query -W -f='${Version}' microsoft-edge-stable)",
    );
    expect(run).toContain(
      'find /var/cache/apt/edge-debs -name \'microsoft-edge-stable_*.deb\' ! -name "microsoft-edge-stable_${version}_*" -delete',
    );
    expect(run).toContain('echo "version=$version" >> "$GITHUB_OUTPUT"');
  });

  // #1498: the entry saved before PulseAudio joined the job held no
  // PulseAudio packages, and with the save keyed on Edge alone it was never
  // saved again, so every run fetched them from the Ubuntu mirror (run
  // 52487362483 failed there). The key names both versions.
  it('keys the cache on both the Edge and the PulseAudio version (#1498)', () => {
    const run = runOf(step(VERSION));
    expect(run).toContain("audio=$(dpkg-query -W -f='${Version}' pulseaudio)");
    expect(run).toContain('test -n "$audio"');
    expect(run).toContain(
      'echo "key=msedge-apt-${version}-pulseaudio-${audio}" >> "$GITHUB_OUTPUT"',
    );
  });

  it('reads the versions after PulseAudio is installed (#1498)', () => {
    expect(at(AUDIO)).toBeGreaterThan(-1);
    expect(at(AUDIO)).toBeLessThan(at(VERSION));
  });

  it('saves only when the restored download is not these versions', () => {
    const s = step(SAVE);
    expect(s.uses).toBe(`actions/cache/save@${TAG}`);
    expect(s.with?.path).toBe(CACHED);
    expect(s.with?.key).toBe('${{ steps.edge.outputs.key }}');
    expect(s.if).toBe(
      '${{ steps.edge-cache.outputs.cache-matched-key != steps.edge.outputs.key }}',
    );
  });

  it.each([KEEP, RESTORE, INSTALL, VERSION])(
    'runs "%s" on every pull request (#1364)',
    (name) => {
      expect(step(name).if).toBeUndefined();
    },
  );

  it('names both cache actions by their exact tag in the file', () => {
    const text = readFileSync('.github/workflows/browsers.yml', 'utf8');
    expect(text).toContain(`actions/cache/restore@${TAG}`);
    expect(text).toContain(`actions/cache/save@${TAG}`);
  });
});
