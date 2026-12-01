import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { env: loadEnv('', fileURLToPath(new URL('../..', import.meta.url)), ''), fileParallelism: false },
});
