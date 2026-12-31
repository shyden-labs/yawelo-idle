import './setup-refusals.ts';
import './svelte-warnings.ts';

/**
 * The unit step's setup (#477): every refusal in setup-refusals.ts, and a
 * Svelte warning failing its test (svelte-warnings.ts, #1303). Each
 * test is held to the runner's 1 s timeout (vitest.config.ts); the per-test
 * CPU check was dropped (#795).
 */
