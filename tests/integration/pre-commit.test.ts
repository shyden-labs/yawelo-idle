import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The pre-commit hook, run for real (#1479 AC2): in a fresh git repository
 * holding this repo's package.json, Prettier config and node_modules, one
 * badly formatted file is staged and another is left unstaged. The hook must
 * format the staged one and leave the other as it was: lint-staged reads the
 * staged files only. TEST_LOCK_HELD stands for the machine-wide queue, which
 * CI does not have.
 */

const ROOT = resolve('.');
const UGLY = '#   Title\n\n\n*  item\n';
const PRETTY = '# Title\n\n- item\n';

function git(dir: string, ...args: string[]): void {
  const run = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  expect(run.status, run.stderr).toBe(0);
}

describe('the pre-commit hook (#1479)', () => {
  it('formats the staged file and leaves an unstaged one untouched', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pre-commit-'));
    try {
      git(dir, 'init', '-q');
      for (const file of ['package.json', '.prettierrc.json']) {
        copyFileSync(join(ROOT, file), join(dir, file));
      }
      symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
      writeFileSync(join(dir, 'staged.md'), UGLY);
      writeFileSync(join(dir, 'unstaged.md'), UGLY);
      git(dir, 'add', 'staged.md');

      const run = spawnSync('sh', [join(ROOT, '.husky/pre-commit')], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, TEST_LOCK_HELD: '1' },
      });

      expect(run.status, run.stdout + run.stderr).toBe(0);
      expect(readFileSync(join(dir, 'staged.md'), 'utf8')).toBe(PRETTY);
      expect(readFileSync(join(dir, 'unstaged.md'), 'utf8')).toBe(UGLY);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is installed in this checkout: git reads hooks from husky', () => {
    const read = spawnSync('git', ['config', '--get', 'core.hooksPath'], {
      encoding: 'utf8',
    });
    expect(read.stdout.trim()).toBe('.husky/_');
  });
});
