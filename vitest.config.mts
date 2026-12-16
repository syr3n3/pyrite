import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@pyrite/compiler': resolve(import.meta.dirname, 'packages/compiler/src/index.ts'),
      '@shared': resolve(import.meta.dirname, 'src/shared'),
    },
  },
  test: {
    // Costumes have no images in tests/vm.ts, and the VM warns about each one.
    onConsoleLog: (log) => !log.startsWith('vm '),
    include: ['packages/*/test/**/*.test.ts', 'src/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
