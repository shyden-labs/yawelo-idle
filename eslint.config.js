import { fileURLToPath } from 'node:url';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import svelteConfig from './apps/web/svelte.config.js';
import { coreDeterminismBlock } from './eslint.core-determinism.ts';
import { platformOnlyBlock } from './eslint.platform-only.ts';
import { noWakeLockBlock } from './eslint.no-wake-lock.ts';

/**
 * One flat config for the whole monorepo. `--max-warnings 0` in the lint
 * script makes every warning a failure (zero-warnings policy, spec §12).
 *
 * Type-aware rules (`strictTypeChecked`) use the TypeScript project service,
 * which finds the nearest tsconfig.json for each file, so every workspace is
 * linted against its own compiler options.
 *
 * Ignores come from `.gitignore` rather than a list kept here, so anything git
 * does not track (build output, cf's local data, local agent scratch) is never
 * linted.
 *
 * `defineConfig` and `includeIgnoreFile` are ESLint core's own (#624): the
 * `typescript-eslint` and `@eslint/compat` versions are deprecated in favour
 * of them.
 */
export default defineConfig(
  includeIgnoreFile(fileURLToPath(new URL('.gitignore', import.meta.url))),
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...svelte.configs.recommended,
  ...astro.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.svelte', '.astro'],
      },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // Every unused parameter, not only those after the last used one: the
      // default let core's contextAt carry a dead `state` (#833).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'all', argsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { parser: tseslint.parser, svelteConfig },
    },
    rules: {
      // A component without <script lang="ts"> is compiled as JavaScript and
      // imports as `any` under strict TypeScript (measured while planning M0).
      'svelte/block-lang': ['error', { script: 'ts' }],
    },
  },
  {
    files: ['**/*.astro'],
    languageOptions: {
      globals: { ...globals.browser },
      // astro-eslint-parser has no projectService: it says so on every run
      // and falls back to the nearest tsconfig.json, which is what `project:
      // true` asks for outright (eslint-plugin-astro README, typed linting).
      parserOptions: {
        parser: tseslint.parser,
        projectService: false,
        project: true,
      },
    },
  },
  {
    files: ['apps/web/src/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
  // The holding page's play rule runs in the visitor's browser (#621).
  {
    files: ['apps/site/holding/public/**/*.js', 'tools/review/keys.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  // Before core's block, which carries the same bans for core's source.
  platformOnlyBlock,
  coreDeterminismBlock,
  // packages/platform, which platform-only skips, is refused wakeLock too (#128).
  noWakeLockBlock,
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
