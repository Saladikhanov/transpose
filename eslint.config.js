import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { transposePlugin } from './packages/eslint-plugin/src/index.ts';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/storybook-static/**',
      '**/.next/**',
      '**/test-results/**',
      '**/next-env.d.ts',
    ],
  },
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' },
      ],
    },
  },
  { files: ['**/*.js', '**/*.mjs'], ...tseslint.configs.disableTypeChecked },
  { files: ['scripts/**'], languageOptions: { globals: globals.node } },
  {
    files: ['apps/api/**/*.ts'],
    rules: { '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }] },
  },
  {
    files: ['apps/web/src/app/**/{page,layout}.tsx'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['**/*.config.{js,ts,mjs}', '**/*.stories.tsx', '**/.storybook/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    ignores: ['packages/ai/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'ai', message: 'Call models only through @transpose/ai (rule ai-layer 1).' }],
          patterns: [
            {
              group: ['@ai-sdk/*', '@anthropic-ai/*'],
              message: 'Call models only through @transpose/ai (rule ai-layer 1).',
            },
          ],
        },
      ],
    },
  },
  { plugins: { transpose: transposePlugin }, rules: { 'transpose/no-comments': 'error' } },
);
