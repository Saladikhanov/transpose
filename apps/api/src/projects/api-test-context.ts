import type { INestApplication } from '@nestjs/common';
import { aiCalls, flowLinks, projects, screens } from '@transpose/db';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, afterEach } from 'vitest';
import { FAKE_SCREEN } from '../ai/fake-screen.ts';
import { createTestApp, removeUploads, type TestAppOptions } from '../test-app.ts';
import { PNG, testDatabase } from './test-helpers.ts';

/**
 * Shared setup for API tests on the real database. Call it once at the top of a test file.
 * It closes the app, deletes its upload folder, and deletes the rows that the test created.
 */
export function useApiTests() {
  const { db, close } = testDatabase();
  const created: string[] = [];
  let app: INestApplication | undefined;

  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
      await removeUploads(app);
    }
    app = undefined;
    if (created.length > 0) {
      const ids = (
        await db.select({ id: screens.id }).from(screens).where(inArray(screens.projectId, created))
      ).map((row) => row.id);
      if (ids.length > 0) await db.delete(aiCalls).where(inArray(aiCalls.screenId, ids));
      await db.delete(projects).where(inArray(projects.id, created));
      created.length = 0;
    }
  });

  afterAll(async () => {
    await close();
  });

  const current = () => {
    if (app === undefined) throw new Error('Call start() first.');
    return app;
  };
  const server = () => current().getHttpServer() as App;

  return {
    db,
    current,
    server,
    async start(options: TestAppOptions): Promise<INestApplication> {
      app = await createTestApp(options);
      return app;
    },
    async upload(): Promise<{ projectId: string; screenId: string }> {
      const body = await this.uploadMany(1);
      const [first] = body.screens;
      if (first === undefined) throw new Error('The upload gave no screen.');
      return { projectId: body.projectId, screenId: first.screenId };
    },
    async uploadMany(
      count: number,
    ): Promise<{ projectId: string; screens: { screenId: string; position: number }[] }> {
      let upload = request(server()).post('/api/projects');
      for (let index = 0; index < count; index += 1)
        upload = upload.attach('screenshot', PNG, `screen-${String(index)}.png`);
      const response = await upload.expect(201);
      const body = response.body as {
        projectId: string;
        screens: { screenId: string; position: number }[];
      };
      created.push(body.projectId);
      return body;
    },
    analyze(ids: { projectId: string; screenId: string }) {
      return request(server())
        .post(`/api/projects/${ids.projectId}/screens/${ids.screenId}/analyze`)
        .buffer(true)
        .parse((response, done) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () => {
            done(null, text);
          });
        });
    },
    approve(ids: { projectId: string; screenId: string }) {
      return request(server())
        .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`)
        .send({ tree: FAKE_SCREEN });
    },
    map(ids: { projectId: string; screenId: string }) {
      return request(server())
        .post(`/api/projects/${ids.projectId}/screens/${ids.screenId}/map`)
        .buffer(true)
        .parse((response, done) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () => {
            done(null, text);
          });
        });
    },
    edit(ids: { projectId: string; screenId: string }, body: unknown) {
      return request(server())
        .post(`/api/projects/${ids.projectId}/screens/${ids.screenId}/edit`)
        .send(body as object)
        .buffer(true)
        .parse((response, done) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () => {
            done(null, text);
          });
        });
    },
    links(projectId: string) {
      return request(server())
        .post(`/api/projects/${projectId}/links`)
        .buffer(true)
        .parse((response, done) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () => {
            done(null, text);
          });
        });
    },
    saveLinks(projectId: string, body: unknown) {
      return request(server())
        .put(`/api/projects/${projectId}/links`)
        .send(body as object);
    },
    savedLinks: (projectId: string) => db.select().from(flowLinks).where(eq(flowLinks.projectId, projectId)),
    saveTree(ids: { projectId: string; screenId: string }, tree: unknown) {
      return request(server())
        .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/component-tree`)
        .send({ tree });
    },
    async seedTree(screenId: string, tree: unknown): Promise<void> {
      await db.update(screens).set({ componentTree: tree }).where(eq(screens.id, screenId));
    },
    rowsFor: (screenId: string) =>
      db.select().from(aiCalls).where(eq(aiCalls.screenId, screenId)).orderBy(aiCalls.createdAt),
  };
}
