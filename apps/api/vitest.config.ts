import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { env: loadEnv('', fileURLToPath(new URL('../..', import.meta.url)), ''), fileParallelism: false },
});
