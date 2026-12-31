import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { isRecord } from './workflow-secrets';

/**
 * Dependabot's pull request titles follow Conventional Commits on every entry
 * (#1519, after shyden-labs/repo-template#531). Dependabot adds a prefix only
 * when it can guess one from recent commits; without `commit-message` a title
 * can read "Bump ...", which fails a pr-title check and never auto-merges
 * (shyden-labs/playwright-devices#184).
 */

const ECOSYSTEMS = ['npm', 'github-actions', 'docker'] as const;

const updates = (): Record<string, unknown>[] => {
  const doc: unknown = parse(readFileSync('.github/dependabot.yml', 'utf8'));
  const list: unknown[] =
    isRecord(doc) && Array.isArray(doc.updates) ? doc.updates : [];
  return list.filter(isRecord);
};

describe('Dependabot titles carry the chore prefix (#1519)', () => {
  it('the test names every ecosystem dependabot.yml carries', () => {
    expect(updates().map((u) => u['package-ecosystem'])).toEqual([
      ...ECOSYSTEMS,
    ]);
  });

  it.each(ECOSYSTEMS)(
    'the %s entry sets commit-message prefix chore with its scope',
    (ecosystem) => {
      const entry = updates().find((u) => u['package-ecosystem'] === ecosystem);
      expect(entry?.['commit-message']).toEqual({
        prefix: 'chore',
        include: 'scope',
      });
    },
  );
});
