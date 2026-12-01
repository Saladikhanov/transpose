import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../test-app.ts';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers ok when the database answers', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/health')
      .expect(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });
});
