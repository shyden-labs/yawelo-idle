/**
 * The roadmap test Worker's test-only secrets (#1476): one home for the
 * values its bindings carry (vitest.roadmap.config.ts) and the tests send
 * (harness.ts), with no import, so the Node config can load it too.
 */
export const DOOR_SECRET = 'test-only-door-secret';
export const WEBHOOK_SECRET = 'test-webhook-secret';
