/**
 * Names the production Worker version tagged with a commit, for a rollback
 * (#621 AC6). deploy-prod.yml tags every deploy with its commit
 * (`cf deploy --tag <sha>`); `cf workers versions list` reports that tag as
 * `annotations["workers/tag"]` (Cloudflare's API reference, Workers >
 * Versions).
 *
 *     node scripts/prod-version.ts versions.json <sha>
 *
 * Prints the one matching version id. No match, two matches, or a listing it
 * cannot read stops the rollback with the reason: it never guesses.
 *
 *     node scripts/prod-version.ts --carries-roadmap version.json
 *
 * Stops the rollback, naming why, when that version is from before the
 * Roadmap Durable Object (#426 AC2, `roadmapRefusal`).
 */
import { readFileSync } from 'node:fs';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function versionFor(listing: unknown, sha: string): string {
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw new Error(`${sha} is not a full commit SHA`);
  if (!Array.isArray(listing))
    throw new Error('the listing is not a list of versions');
  const versions = listing.map((each: unknown) => {
    if (!isRecord(each) || typeof each['id'] !== 'string')
      throw new Error('a version has no id');
    const annotations = each['annotations'];
    const tag = isRecord(annotations) ? annotations['workers/tag'] : undefined;
    return { id: each['id'], tag: typeof tag === 'string' ? tag : undefined };
  });
  const matches = versions.filter(({ tag }) => tag === sha);
  const [only] = matches;
  if (only === undefined)
    throw new Error(
      `no version is tagged ${sha}; tags seen: ${versions.map(({ tag }) => tag ?? '(none)').join(', ')}`,
    );
  if (matches.length > 1)
    throw new Error(
      `${String(matches.length)} versions are tagged ${sha}: ${matches.map(({ id }) => id).join(', ')}`,
    );
  return only.id;
}

const ROLLBACKS =
  'https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/';

/**
 * Why a rollback must not return to this version, or undefined when it may
 * (#426 AC2). Cloudflare refuses a rollback across "a Durable Object class
 * lifecycle change (via exports or the legacy migrations array)" (Workers >
 * Rollbacks > Limits). Production's first site release created the
 * `Roadmap` class, so every version before it (the holding page) is out of
 * reach; this names that before any traffic moves. `version` is what
 * `cf workers versions get` prints: the version's `exports` map names each
 * class with its `type` (Cloudflare's API reference, Workers > Versions).
 */
export function roadmapRefusal(version: unknown): string | undefined {
  if (!isRecord(version))
    return 'the version detail is not an object, so the rollback cannot tell whether it carries the Roadmap class';
  const exported = isRecord(version['exports']) ? version['exports'] : {};
  const roadmap = exported['Roadmap'];
  if (isRecord(roadmap) && roadmap['type'] === 'durable-object')
    return undefined;
  const id = typeof version['id'] === 'string' ? version['id'] : '(no id)';
  const names = Object.keys(exported);
  return `version ${id} does not export the Roadmap Durable Object (exports: ${names.length > 0 ? names.join(', ') : 'none'}), so it is from before production's roadmap: Cloudflare refuses a rollback across a Durable Object class lifecycle change (${ROLLBACKS})`;
}

if (import.meta.main && process.argv[2] === '--carries-roadmap') {
  const [file] = process.argv.slice(3);
  if (file === undefined)
    throw new Error(
      'usage: node scripts/prod-version.ts --carries-roadmap <version.json>',
    );
  const refusal = roadmapRefusal(
    JSON.parse(readFileSync(file, 'utf8')) as unknown,
  );
  if (refusal !== undefined) throw new Error(refusal);
} else if (import.meta.main) {
  const [file, sha] = process.argv.slice(2);
  if (file === undefined || sha === undefined)
    throw new Error(
      'usage: node scripts/prod-version.ts <versions.json> <sha>',
    );
  console.log(
    versionFor(JSON.parse(readFileSync(file, 'utf8')) as unknown, sha),
  );
}
