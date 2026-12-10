import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Rules from the subject: no `this` in client code, and no table, canvas or svg.
const noThis = {
  selector: 'ThisExpression',
  message: 'The subject forbids `this` in client code.',
}
const noForbiddenElements = {
  selector: "JSXOpeningElement[name.name=/^(table|canvas|svg)$/]",
  message: 'The subject forbids <table>, <canvas> and <svg>.',
}

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'no-restricted-syntax': ['error', noThis, noForbiddenElements],
    },
  },
  {
    // Custom Error subclasses are the one place `this` is allowed.
    files: ['src/**/errors.ts'],
    rules: {
      'no-restricted-syntax': ['error', noForbiddenElements],
    },
  },
  {
    files: ['*.config.{ts,js}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
])
