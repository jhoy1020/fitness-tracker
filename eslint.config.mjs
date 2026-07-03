import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/out/**', '**/release/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Architecture rule: everything below the Electron shell stays
    // platform-agnostic so it can be reused for a web/mobile app.
    files: ['packages/core/**', 'packages/ui/**', 'packages/garmin/**', 'packages/db/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'electron',
              message:
                'Packages must stay platform-agnostic. Electron is only allowed in apps/desktop.',
            },
          ],
          patterns: ['electron/*'],
        },
      ],
    },
  },
)
