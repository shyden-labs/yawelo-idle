import { readFileSync } from 'node:fs';
import { parse } from 'jsonc-parser';
import { describe, expect, it } from 'vitest';
import {
  PROD_WRANGLER_CONFIGS,
  TEST_WRANGLER_CONFIGS,
  WRANGLER_CONFIGS,
} from './wrangler-configs';

/**
 * Every deployed Worker states its cron triggers, even when it has none
 * (#1188). wrangler sends a Worker's schedules on deploy only when the
 * config names `triggers.crons` (wrangler 4.169.1, `if (crons)` before the
 * PUT to `/schedules`): with the key missing, whatever crons the Worker had
 * stay. #1088 removed the site Worker's `scheduled()` handler and its
 * `triggers` block, and the old ten-minute cron kept firing on dev,
 * throwing "Handler does not export a scheduled() function" 144 times a
 * day. An explicit empty list clears it on the next deploy. No Worker here
 * runs on a timer, so each list is empty.
 *
 * Read as raw JSONC: wrangler's own reader fills a missing `triggers` in,
 * which would hide the very gap this holds.
 *
 * Assets-only Workers (no `main`) state nothing and are held to that:
 * Cloudflare refuses triggers on them ("Triggers cannot be added to a Worker
 * that only has static assets", the production yawelo-idle-site's settings,
 * read 2026-12-02), so they cannot carry an old cron, and an empty list sent
 * to one is an untested risk to its deploy.
 */
const DEPLOYED = [
  ...WRANGLER_CONFIGS,
  ...PROD_WRANGLER_CONFIGS,
  ...TEST_WRANGLER_CONFIGS,
] as const;

const raw = (file: string): { main?: unknown; triggers?: unknown } =>
  parse(readFileSync(file, 'utf8')) as { main?: unknown; triggers?: unknown };

const WITH_CODE = DEPLOYED.filter((file) => raw(file).main !== undefined);
const ASSETS_ONLY = DEPLOYED.filter((file) => raw(file).main === undefined);

describe('cron triggers (#1188)', () => {
  it.each(WITH_CODE)(
    '%s states an empty crons list, so a deploy clears any old cron',
    (file) => {
      expect(raw(file).triggers).toEqual({ crons: [] });
    },
  );

  it.each(ASSETS_ONLY)(
    '%s is assets-only and states no triggers, which Cloudflare refuses there',
    (file) => {
      expect(raw(file)).not.toHaveProperty('triggers');
    },
  );
});
