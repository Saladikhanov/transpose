import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module.ts';
import { loadConfig } from './config.ts';
import { configureApp } from './configure-app.ts';

/** Starts the app for a test. `env` overrides the environment, for example a database that does not answer. */
export async function createTestApp(env: Readonly<Record<string, string>> = {}): Promise<INestApplication> {
  const config = loadConfig({ ...process.env, ...env });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(config)] }).compile();
  const app = configureApp(moduleRef.createNestApplication());
  app.useLogger(false);
  await app.init();
  return app;
}
