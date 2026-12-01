import { defineConfig } from '@playwright/test';

const apiPort = 4100;
const webPort = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] === undefined ? 0 : 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${String(webPort)}`, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node --env-file-if-exists=../../.env --import @swc-node/register/esm-register src/main.ts',
      cwd: '../api',
      url: `http://localhost:${String(apiPort)}/api/health`,
      env: {
        API_PORT: String(apiPort),
        AI_PROVIDER: 'fake',
        AI_FAKE_DELAY_MS: '400',
        UPLOAD_DIR: '../../.data/e2e-uploads',
      },
      timeout: 60_000,
    },
    {
      command: `pnpm exec next start --port ${String(webPort)}`,
      url: `http://localhost:${String(webPort)}`,
      env: { API_URL: `http://localhost:${String(apiPort)}` },
      timeout: 60_000,
    },
  ],
});
