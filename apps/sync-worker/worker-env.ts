/**
 * Checked only by tsconfig.worker.json, with the Workers types `cf workers
 * types` generates: the bindings this Worker's cloudflare.config.ts declares
 * (the generated `Env`) must fit what src/index.ts reads. src itself names no
 * generated type, so the Node harness tests can import it
 * (shyden-labs/repo-template#519).
 */
import type worker from './src/index';

type HandlerEnv = Parameters<(typeof worker)['fetch']>[1];

export const generatedEnvFits = (env: Env): HandlerEnv => env;
