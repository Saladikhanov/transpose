import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../test-app.ts';

describe('GET /api/health', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('answers ok when the database answers', async () => {
    app = await createTestApp();
    const response = await request(app.getHttpServer() as App)
      .get('/api/health')
      .expect(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('answers 503 when the database does not answer', async () => {
    app = await createTestApp({
      env: { DATABASE_URL: 'postgres://transpose:transpose@localhost:1/transpose' },
    });
    const response = await request(app.getHttpServer() as App)
      .get('/api/health')
      .expect(503);
    expect(response.body).toEqual({ status: 'error', database: 'unreachable' });
  });
});
