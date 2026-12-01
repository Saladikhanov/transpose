import 'reflect-metadata';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AiSetup } from '@transpose/ai';
import { AI_SETUP } from './ai/ai.module.ts';
import { AppModule } from './app.module.ts';
import { loadConfig } from './config.ts';
import { configureApp } from './configure-app.ts';

/** Options of {@link createTestApp}. */
export interface TestAppOptions {
  /** Overrides the environment, for example a database that does not answer. */
  readonly env?: Readonly<Record<string, string>>;
  /** Replaces the AI provider, for example a fake that fails on purpose. */
  readonly ai?: AiSetup;
}

/** Starts the app for a test. Uploads go to a new folder under the system temp directory. */
export async function createTestApp({ env = {}, ai }: TestAppOptions = {}): Promise<INestApplication> {
  const config = loadConfig({
    UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'transpose-uploads-')),
    ...process.env,
    ...env,
  });
  const builder = Test.createTestingModule({ imports: [AppModule.register(config)] });
  if (ai !== undefined) builder.overrideProvider(AI_SETUP).useValue(ai);
  const app = configureApp((await builder.compile()).createNestApplication());
  app.useLogger(false);
  await app.init();
  return app;
}
