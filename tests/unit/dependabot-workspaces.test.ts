import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { isRecord } from './workflow-secrets';

/**
 * Dependabot's npm entry lists the root alone (#1521, after
 * shyden-labs/repo-template#536). A workspace folder listed beside `/` makes
 * Dependabot open a second pull request that bumps that folder's package.json
 * without the root lockfile, so `npm ci` refuses it
 * (dependabot/dependabot-core#11487). The root entry already covers every
 * workspace the root package.json names.
 */

const npmEntry = (): Record<string, unknown> => {
  const doc: unknown = parse(readFileSync('.github/dependabot.yml', 'utf8'));
  const updates: unknown[] =
    isRecord(doc) && Array.isArray(doc.updates) ? doc.updates : [];
  const npm = updates.find(
    (u) => isRecord(u) && u['package-ecosystem'] === 'npm',
  );
  return isRecord(npm) ? npm : {};
};

describe('Dependabot keeps npm workspace folders out of the npm entry (#1521)', () => {
  it('the root package.json names workspaces, so the rule applies', () => {
    const manifest: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
    const workspaces = isRecord(manifest) ? manifest.workspaces : undefined;
    expect(Array.isArray(workspaces) && workspaces.length > 0).toBe(true);
  });

  it('the npm entry lists only the root folder', () => {
    const entry = npmEntry();
    const listed = [
      ...(entry.directory === undefined ? [] : [entry.directory]),
      ...(Array.isArray(entry.directories)
        ? (entry.directories as unknown[])
        : []),
    ];
    expect(listed).toEqual(['/']);
  });
});
