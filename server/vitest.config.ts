import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The executable entry point only wires process env and logging; server
      // behavior remains covered through the exported factory and smoke test.
      exclude: ['src/**/*.test.ts', 'src/main.ts'],
      reporter: ['text', 'lcov', 'json-summary'],
      thresholds: { statements: 70, functions: 70, lines: 70, branches: 50 },
    },
  },
})
