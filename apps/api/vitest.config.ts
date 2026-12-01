import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Tests take only `DATABASE_URL` from the root `.env`, and always use the fake AI provider.
 * A shell value wins over `.env`. No key from `.env` reaches a test.
 */
function testEnv(): Record<string, string> {
  const file = loadEnv('', fileURLToPath(new URL('../..', import.meta.url)), '');
  const url = process.env.DATABASE_URL ?? file.DATABASE_URL;
  return { ...(url === undefined ? {} : { DATABASE_URL: url }), AI_PROVIDER: 'fake' };
}

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { env: testEnv(), fileParallelism: false },
});
