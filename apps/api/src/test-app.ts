import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module.ts';
import { loadConfig } from './config.ts';

/** Starts the app for a test, with the real database from `DATABASE_URL`. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(loadConfig(process.env))],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.useLogger(false);
  app.setGlobalPrefix('api');
  await app.init();
  return app;
}
