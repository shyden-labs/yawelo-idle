/**
 * Writes TEST's holding page's secrets file (#784 AC4) and prints its path.
 *
 *     TEST_DOOR_SECRET=… node scripts/test-secrets.ts
 *
 * The TEST deploy then runs `cf deploy --secrets-file <path>`, which uploads
 * the door secret with the Worker version itself, so the page answers only
 * requests its door (test.yaweloidle.com) sends. The secret is kept in one
 * place, the `test` environment's TEST_DOOR_SECRET; nobody types it into
 * Cloudflare. The file's rules are scripts/secrets-file.ts's, as for
 * scripts/dev-secrets.ts.
 */
import { writeSecretsFileFrom } from './secrets-file.ts';

/** The Worker secret, and the `test` environment secret it comes from. */
const SOURCES = { DOOR_SECRET: 'TEST_DOOR_SECRET' } as const;

export function writeSecretsFile(
  values: Partial<Record<keyof typeof SOURCES, string>>,
): string {
  return writeSecretsFileFrom('test-secrets', SOURCES, values);
}

if (import.meta.main) {
  console.log(
    writeSecretsFile({ DOOR_SECRET: process.env['TEST_DOOR_SECRET'] }),
  );
}
