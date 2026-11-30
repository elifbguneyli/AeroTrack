import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import tseslint from 'typescript-eslint';

const reactBan = [
  { name: 'react', message: 'src/domain and src/lib must stay framework-free (architecture section 4).' },
  { name: 'react-dom', message: 'src/domain and src/lib must stay framework-free.' },
  { name: 'react-router-dom', message: 'src/domain and src/lib must stay framework-free.' },
  { name: 'recharts', message: 'src/domain and src/lib must stay framework-free.' },
  { name: 'lucide-react', message: 'src/domain and src/lib must stay framework-free.' },
];

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['error', { allowConstantExport: true }],
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}', 'src/lib/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: reactBan,
          patterns: [
            { group: ['react/*', 'react-dom/*', '@/pages', '@/pages/*', '@/components', '@/components/*'], message: 'No UI imports in src/domain or src/lib.' },
            { group: ['**/pages/*', '**/components/*'], message: 'No UI imports in src/domain or src/lib.' },
          ],
        },
      ],
    },
  },
  {
    files: ['*.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
);
