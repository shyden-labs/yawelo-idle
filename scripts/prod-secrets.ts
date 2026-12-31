/**
 * Writes the production site Worker's secrets file (#426 AC1, #425 AC5) and
 * prints its path.
 *
 *     ROADMAP_WEBHOOK_SECRET=… ROADMAP_APP_KEY=… node scripts/prod-secrets.ts
 *
 * The release then runs `cf deploy --secrets-file <path>`, which uploads them
 * with the Worker version itself. Each is kept in one place, a `production`
 * environment secret (Shyden's steps, #759 AC3); nobody types one into
 * Cloudflare. The file's rules are scripts/secrets-file.ts's, as for
 * scripts/dev-secrets.ts.
 */
import { writeSecretsFileFrom } from './secrets-file.ts';

/** Each Worker secret, and the `production` environment secret it comes from. */
const SOURCES = {
  ROADMAP_WEBHOOK_SECRET: 'ROADMAP_WEBHOOK_SECRET',
  ROADMAP_APP_KEY: 'ROADMAP_APP_KEY',
} as const;

export function writeSecretsFile(
  values: Partial<Record<keyof typeof SOURCES, string | undefined>>,
): string {
  return writeSecretsFileFrom('prod-secrets', SOURCES, values);
}

/** The secrets file from the release step's environment, as CI runs it. */
export function fromEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): string {
  return writeSecretsFile({
    ROADMAP_WEBHOOK_SECRET: environment['ROADMAP_WEBHOOK_SECRET'],
    ROADMAP_APP_KEY: environment['ROADMAP_APP_KEY'],
  });
}

if (import.meta.main) console.log(fromEnvironment(process.env));
