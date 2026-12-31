import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/try-download.ts as CI's Edge steps call it (#1250), with real
 * processes under the real `timeout`. What each kind of failure leads to is
 * tests/unit/try-download.test.ts's.
 */

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'try-download-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The script over a shell command run in this test's own folder. */
function tryDownload(shell: string): { status: number | null; out: string } {
  const { status, stdout } = spawnSync(
    process.execPath,
    ['scripts/try-download.ts', 'Edge', '2', '1', '0', 'sh', '-c', shell],
    { encoding: 'utf8', env: { ...process.env, DIR: dir } },
  );
  return { status, out: stdout };
}

describe('the download step, run for real (#1250)', () => {
  it('stops a stalled try at its limit, names it, and passes on the second', () => {
    const { status, out } = tryDownload(
      'echo "Get:1 http://mirror edge"; if [ ! -e "$DIR/first" ]; then touch "$DIR/first"; sleep 30; fi; echo installed >&2',
    );
    expect(out).toBe(
      [
        'Get:1 http://mirror edge',
        '::warning::Edge download stalled at 1 s (try 1 of 2); its last download was: Get:1 http://mirror edge',
        'Get:1 http://mirror edge',
        'installed',
        '',
      ].join('\n'),
    );
    expect(status).toBe(0);
  });

  it('passes a failure that is not a download straight on, after one try', () => {
    const { status, out } = tryDownload('echo tried; exit 3');
    expect(out).toBe(
      'tried\n::error::Edge install failed with exit 3, and not while downloading, so it is not tried again\n',
    );
    expect(status).toBe(3);
  });

  it('refuses a call with no command, saying how it is used', () => {
    const { status, stderr } = spawnSync(
      process.execPath,
      ['scripts/try-download.ts', 'Edge', '2', '1', '0'],
      { encoding: 'utf8' },
    );
    expect(stderr).toContain('usage: try-download.ts');
    expect(status).toBe(2);
  });
});
