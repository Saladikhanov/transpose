import 'reflect-metadata';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AiSetup } from '@transpose/ai';
import { AI_SETUP } from './ai/ai.module.ts';
import { AppModule } from './app.module.ts';
import { ExpiryService } from './projects/expiry.service.ts';
import { CONFIG, loadConfig, type Config } from './config.ts';
import { configureApp } from './configure-app.ts';

/** Options of {@link createTestApp}. */
export interface TestAppOptions {
  /** Overrides the environment, for example a database that does not answer. */
  readonly env?: Readonly<Record<string, string>>;
  /** Replaces the AI provider, for example a fake that fails on purpose. */
  readonly ai?: AiSetup;
}

/**
 * Starts the app for a test. Uploads go to a new folder under the system temp directory; `removeUploads` deletes it.
 * The hourly expiry job does not run in tests.
 */
export async function createTestApp({ env = {}, ai }: TestAppOptions = {}): Promise<INestApplication> {
  const config = loadConfig({
    UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'transpose-uploads-')),
    ...process.env,
    ...env,
  });
  // Why: the expiry job deletes every expired row in the shared dev database; tests call deleteExpired themselves.
  const builder = Test.createTestingModule({ imports: [AppModule.register(config)] })
    .overrideProvider(ExpiryService)
    .useValue({});
  if (ai !== undefined) builder.overrideProvider(AI_SETUP).useValue(ai);
  const app = configureApp((await builder.compile()).createNestApplication());
  app.useLogger(false);
  await app.init();
  return app;
}

/** Deletes the upload folder of a test app. */
export async function removeUploads(app: INestApplication): Promise<void> {
  await rm(app.get<Config>(CONFIG).UPLOAD_DIR, { recursive: true, force: true });
}
