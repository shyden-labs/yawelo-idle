import { describe, expect, it } from 'vitest';
import { roadmapRefusal, versionFor } from '../../scripts/prod-version';

/**
 * Finding the production Worker version a rollback returns to (#621 AC6):
 * each deploy is tagged with its commit (`cf deploy --tag`), and
 * `cf workers versions list` reports the tag as `annotations["workers/tag"]`
 * (Cloudflare's API reference, Workers > Versions).
 */
const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const version = (id: string, tag: string | undefined): unknown => ({
  id,
  annotations: tag === undefined ? {} : { 'workers/tag': tag },
});

describe('the version a rollback returns to', () => {
  it('is the one version tagged with the commit', () => {
    expect(versionFor([version('v1', A), version('v2', B)], A)).toBe('v1');
  });

  it('refuses a commit no version carries, naming the tags it saw', () => {
    expect(() =>
      versionFor([version('v2', B), version('v3', undefined)], A),
    ).toThrow(`no version is tagged ${A}; tags seen: ${B}, (none)`);
  });

  it('refuses a commit two versions carry', () => {
    expect(() => versionFor([version('v1', A), version('v4', A)], A)).toThrow(
      `2 versions are tagged ${A}: v1, v4`,
    );
  });

  it('refuses a listing that is not an array of versions', () => {
    expect(() => versionFor({ versions: [] }, A)).toThrow(
      'not a list of versions',
    );
  });

  it('refuses a version with no id', () => {
    expect(() =>
      versionFor([{ annotations: { 'workers/tag': A } }], A),
    ).toThrow('a version has no id');
  });

  it('refuses a commit that is not a full 40-character SHA', () => {
    expect(() => versionFor([version('v1', A)], 'abc123')).toThrow(
      'abc123 is not a full commit SHA',
    );
  });
});

describe('a rollback target must carry the Roadmap class (#426 AC2)', () => {
  // Cloudflare, Workers > Rollbacks > Limits: "rollbacks will not be allowed
  // if: A Durable Object class lifecycle change (via exports or the legacy
  // migrations array) has occurred between the version in the active
  // deployment and the version selected to roll back to."
  const carrying = {
    id: 'v9',
    exports: { Roadmap: { type: 'durable-object', storage: 'sqlite' } },
  };

  it('allows a version that exports the Roadmap Durable Object', () => {
    expect(roadmapRefusal(carrying)).toBeUndefined();
  });

  it('refuses a holding-page version, which exports nothing, naming Cloudflare’s rule', () => {
    const refusal = roadmapRefusal({ id: 'v1' });
    expect(refusal).toContain('v1');
    expect(refusal).toContain('Roadmap');
    expect(refusal).toContain('Durable Object class lifecycle change');
    expect(refusal).toContain(
      'https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/',
    );
  });

  it('refuses a version whose exports lack the Roadmap class', () => {
    expect(
      roadmapRefusal({
        id: 'v2',
        exports: { Other: { type: 'durable-object' } },
      }),
    ).toContain('exports: Other');
  });

  it('refuses a version whose Roadmap export is not a Durable Object', () => {
    expect(
      roadmapRefusal({ id: 'v3', exports: { Roadmap: { type: 'worker' } } }),
    ).toContain('exports: Roadmap');
  });

  it.each([null, [], 'v1'])(
    'refuses an answer that is not a version: %j',
    (answer) => {
      expect(roadmapRefusal(answer)).toBe(
        'the version detail is not an object, so the rollback cannot tell whether it carries the Roadmap class',
      );
    },
  );
});
