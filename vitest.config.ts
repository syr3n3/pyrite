import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@pyrite/compiler': resolve(__dirname, 'packages/compiler/src/index.ts'),
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'src/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
