import { resolve } from 'node:path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';

const alias = {
  '@pyrite/compiler': resolve(__dirname, 'packages/compiler/src/index.ts'),
  '@shared': resolve(__dirname, 'src/shared'),
};

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    resolve: { alias },
    plugins: [react()],
    build: {
      // Monaco alone is several megabytes of source; minified it parses noticeably faster.
      minify: true,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          preview: resolve(__dirname, 'src/renderer/preview/preview.html'),
        },
        // TurboWarp uses eval on purpose to compile projects; the preview frame's CSP allows it.
        onwarn(warning, warn) {
          if (warning.code === 'EVAL' && warning.id?.includes('@turbowarp/scaffolding')) return;
          warn(warning);
        },
      },
    },
    worker: { format: 'es' },
  },
});
