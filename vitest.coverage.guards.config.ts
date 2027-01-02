import type { ViteUserConfig } from 'vitest/config';
import { COVERAGE } from './scripts/coverage-config.ts';
import { TYPESCRIPT_FILES } from './scripts/vite-typescript.ts';
import guards from './vitest.guards.config.ts';

// The guards suite under coverage (#728), as its own config runs it: run by
// `npm run test:coverage`, never by hand. Spreads, not a call: tests load it.
export default {
  ...guards,
  oxc: TYPESCRIPT_FILES,
  test: {
    ...guards.test,
    coverage: { ...COVERAGE, reportsDirectory: 'coverage/guards' },
  },
} satisfies ViteUserConfig;
