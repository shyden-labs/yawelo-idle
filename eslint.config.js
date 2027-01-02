import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import { importX } from 'eslint-plugin-import-x';
import svelteConfig from './apps/web/svelte.config.js';
import { coreDeterminismBlock } from './eslint.core-determinism.ts';
import { platformOnlyBlock } from './eslint.platform-only.ts';
import { noWakeLockBlock } from './eslint.no-wake-lock.ts';

const root = import.meta.dirname;

/** Each npm workspace (`apps/*`, `packages/*` with a package.json). */
const workspaces = ['apps', 'packages'].flatMap((group) =>
  readdirSync(new URL(group, import.meta.url), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(
          new URL(`${group}/${entry.name}/package.json`, import.meta.url),
        ),
    )
    .map((entry) => `${group}/${entry.name}`),
);

/**
 * A workspace's file may import what its own package.json declares or what
 * the root declares: shared tools (Vitest, TypeScript) live at the root, the
 * usual npm workspaces layout (#1314).
 */
const workspaceDependencyBlocks = workspaces.map((workspace) => ({
  files: [`${workspace}/**`],
  rules: {
    'import-x/no-extraneous-dependencies': [
      'error',
      { packageDir: [`${root}/${workspace}`, root] },
    ],
  },
}));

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
    plugins: { 'import-x': importX },
    rules: {
      // Every package a file imports is declared in the nearest package.json,
      // so nothing resolves only through npm's hoisting (#1314).
      // Type-only imports are left out (the rule's default): they are erased
      // at build, and the root's two of miniflare must stay undeclared, since
      // only Cloudflare's tools may bring the Workers runtime (#506).
      'import-x/no-extraneous-dependencies': 'error',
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
  ...workspaceDependencyBlocks,
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  // A CommonJS file imports with require: under verbatimModuleSyntax an
  // `import` cannot be written in one, and `import x = require()` is not
  // erasable. The desktop shell's sandboxed preload must be CommonJS (#256).
  {
    files: ['**/*.cts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
