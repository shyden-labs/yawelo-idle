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
  values: Partial<Record<keyof typeof SOURCES, string | undefined>>,
): string {
  return writeSecretsFileFrom('test-secrets', SOURCES, values);
}

/** The secrets file from the deploy step's environment, as CI runs it. */
export function fromEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): string {
  return writeSecretsFile({ DOOR_SECRET: environment['TEST_DOOR_SECRET'] });
}

if (import.meta.main) console.log(fromEnvironment(process.env));
