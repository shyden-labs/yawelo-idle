import { configDefaults, type ViteUserConfig } from 'vitest/config';
import { BUDGET_TESTS, COVERAGE } from './scripts/coverage-config.ts';
import { TYPESCRIPT_FILES } from './scripts/vite-typescript.ts';
import pacing from './vitest.pacing.config.ts';

// The pacing suite under coverage (#728), as its own config runs it, but for
// its time-budget tests (BUDGET_TESTS): run by `npm run test:coverage`,
// never by hand. Spreads, not a call: tests load it.
export default {
  ...pacing,
  oxc: TYPESCRIPT_FILES,
  test: {
    ...pacing.test,
    exclude: [...configDefaults.exclude, ...BUDGET_TESTS],
    coverage: { ...COVERAGE, reportsDirectory: 'coverage/pacing' },
  },
} satisfies ViteUserConfig;
