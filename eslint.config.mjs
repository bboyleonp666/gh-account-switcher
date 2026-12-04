import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['extension/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: { 'no-unused-vars': ['error', { vars: 'local' }] },
  },
  { ignores: ['demo/'] },
  {
    files: ['extension/content.js'],
    languageOptions: { globals: { AccountRules: 'readonly', GitHubSession: 'readonly' } },
  },
  {
    files: ['extension/popup.js'],
    languageOptions: { globals: { AccountRules: 'readonly', GitHubSession: 'readonly' } },
  },
];
