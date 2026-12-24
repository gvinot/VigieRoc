import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/coverage/',
      'apps/web/public/mockServiceWorker.js',
      'apps/web/parcours-resultats/',
      'apps/web/playwright-report/',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // Écrans React : règles des hooks.
    files: ['apps/web/src/**/*.tsx', 'apps/web/src/**/*.ts'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // Serveur NestJS : un module est une classe décorée, souvent vide.
    files: ['apps/api/src/**/*.ts'],
    rules: { '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }] },
  },
  {
    // Les règles métier ne lisent jamais l'horloge : la date du jour leur est passée (phase D).
    files: ['packages/domain/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message:
            'packages/domain ne lit pas la date système : passez la date du jour en paramètre.',
        },
        {
          selector: "MemberExpression[object.name='Date'][property.name='now']",
          message:
            'packages/domain ne lit pas la date système : passez la date du jour en paramètre.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Tout import qui n'est pas relatif (./ ou ../) est refusé.
              regex: '^(?!\\.{1,2}/)',
              message: 'packages/domain ne dépend de rien (phase D).',
            },
          ],
        },
      ],
    },
  },
);
