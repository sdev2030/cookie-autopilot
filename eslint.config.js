import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'pnpm-lock.yaml'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Node-side tooling scripts (build, QA harnesses) may use Node + browser globals.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        // Node
        console: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
        // Browser (QA harnesses drive pages and evaluate inside them)
        document: 'readonly',
        window: 'readonly',
        getComputedStyle: 'readonly',
        location: 'readonly',
        chrome: 'readonly',
        innerHeight: 'readonly',
        innerWidth: 'readonly',
      },
    },
    rules: {
      'no-useless-assignment': 'off',
    },
  },
);
