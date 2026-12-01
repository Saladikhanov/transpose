import { existsSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { aiCalls, projects, screens } from '@transpose/db';
import type { SemanticTree } from '@transpose/events';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { FAKE_SCREEN, fakeScreenScript } from '../ai/fake-screen.ts';
import { CONFIG, type Config } from '../config.ts';
import { createTestApp } from '../test-app.ts';
import { ProjectsService } from './projects.service.ts';
import { eventsOf, fakeAi, PNG, testDatabase } from './test-helpers.ts';

const { db, close } = testDatabase();
const created: string[] = [];
let app: INestApplication | undefined;

const server = () => {
  if (app === undefined) throw new Error('No app.');
  return app.getHttpServer() as App;
};

async function upload(): Promise<{ projectId: string; screenId: string }> {
  const response = await request(server())
    .post('/api/projects')
    .attach('screenshot', PNG, 'screen.png')
    .expect(201);
  const body = response.body as { projectId: string; screenId: string };
  created.push(body.projectId);
  return body;
}

function analyze(ids: { projectId: string; screenId: string }) {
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
}

const rowsFor = (screenId: string) =>
  db.select().from(aiCalls).where(eq(aiCalls.screenId, screenId)).orderBy(aiCalls.createdAt);

afterEach(async () => {
  await app?.close();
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

describe('POST /api/projects', () => {
  it('stores a PNG and returns the project and screen ids', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    const [row] = await db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(row).toMatchObject({ projectId: ids.projectId, mimeType: 'image/png' });
    const config = app.get<Config>(CONFIG);
    expect(existsSync(join(config.UPLOAD_DIR, row?.filePath ?? 'missing'))).toBe(true);
  });

  it.each([
    ['a PDF', Buffer.from('%PDF-1.7 content'), 'not a PNG, JPEG or WebP'],
    ['a file over 5 MB', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'larger than 5 MB'],
  ])('refuses %s with 400', async (_name, file, message) => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const response = await request(server())
      .post('/api/projects')
      .attach('screenshot', file, 'file.bin')
      .expect(400);
    expect(JSON.stringify(response.body)).toContain(message);
  });

  it('refuses a request with no file', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    await request(server()).post('/api/projects').expect(400);
  });
});

describe('POST /api/projects/:id/screens/:id/analyze', () => {
  it('streams regions and elements in order, then the tree, usage and done', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    const response = await analyze(ids)
      .expect(200)
      .expect('content-type', /text\/event-stream/);
    const events = eventsOf(response);
    expect(events.map((event) => event.id)).toEqual(events.map((_, index) => index));
    expect(
      events.map((event) =>
        event.type === 'region.found'
          ? `region:${event.region.id}`
          : event.type === 'element.found'
            ? `element:${event.element.id}`
            : event.type,
      ),
    ).toEqual([
      'step.started',
      'screen.started',
      'region:r1',
      'element:e1',
      'element:e2',
      'region:r2',
      'element:e3',
      'element:e4',
      'element:e5',
      'screen.done',
      'usage',
      'done',
    ]);
    const [screen] = await db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(screen?.semanticTree).toEqual(FAKE_SCREEN);
    const rows = await rowsFor(ids.screenId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      step: 'analyze',
      status: 'ok',
      provider: 'fake',
      promptName: 'analyze',
      promptVersion: '1',
      repairs: 0,
    });
  });

  it('answers 404 before streaming when the screen does not exist', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    await analyze({ projectId: ids.projectId, screenId: '00000000-0000-4000-8000-000000000000' }).expect(404);
  });

  it('repairs an invalid answer once and traces both calls', async () => {
    const invalid: SemanticTree = {
      ...FAKE_SCREEN,
      regions: [
        { id: 'r1', role: 'form', label: 'x', elements: [] },
        { id: 'r1', role: 'form', label: 'y', elements: [] },
      ],
    };
    app = await createTestApp({
      ai: fakeAi([{ kind: 'object', partials: [], object: invalid }, fakeScreenScript()]),
    });
    const ids = await upload();
    const events = eventsOf(await analyze(ids).expect(200));
    expect(events.map((event) => event.type)).toContain('repair.attempt');
    expect(events.at(-3)).toMatchObject({ type: 'screen.done', tree: FAKE_SCREEN });
    expect((await rowsFor(ids.screenId)).map((row) => row.repairs)).toEqual([0, 1]);
  });

  it('gives up after 2 repairs, marks the fallback, and sends a retryable error', async () => {
    app = await createTestApp({ ai: fakeAi([{ kind: 'object', partials: [], object: { screen: {} } }]) });
    const ids = await upload();
    const events = eventsOf(await analyze(ids).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ type: 'error', retryable: true });
    const rows = await rowsFor(ids.screenId);
    expect(rows.map((row) => [row.repairs, row.fallback])).toEqual([
      [0, false],
      [1, false],
      [2, true],
    ]);
  });

  it('retries a busy model twice, then sends a retryable error', async () => {
    app = await createTestApp({ ai: fakeAi([{ kind: 'http-error', statusCode: 503 }]) });
    const ids = await upload();
    const events = eventsOf(await analyze(ids).expect(200));
    expect(events.filter((event) => event.type === 'retry')).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({
      type: 'error',
      retryable: true,
      message: 'The model is busy. Try again in a minute.',
    });
    expect(await rowsFor(ids.screenId)).toMatchObject([{ status: 'error', retries: 2 }]);
  }, 15_000);

  it('cancels the model call when the client disconnects', async () => {
    app = await createTestApp({ ai: fakeAi([{ kind: 'hang' }]) });
    await app.listen(0);
    const ids = await upload();
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const client = new AbortController();
    const response = await fetch(
      `http://localhost:${String(port)}/api/projects/${ids.projectId}/screens/${ids.screenId}/analyze`,
      {
        method: 'POST',
        signal: client.signal,
      },
    );
    const reader = response.body?.getReader();
    await reader?.read();
    client.abort();
    let rows = await rowsFor(ids.screenId);
    for (let tries = 0; rows.length === 0 && tries < 50; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await rowsFor(ids.screenId);
    }
    expect(rows).toMatchObject([{ status: 'cancelled' }]);
  });
});

describe('PUT /api/projects/:id/screens/:id/plan', () => {
  it('saves the approved tree', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    const response = await request(server())
      .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`)
      .send({ tree: FAKE_SCREEN })
      .expect(200);
    expect((response.body as { approvedAt: string }).approvedAt).toMatch(/^\d{4}-/);
    const [screen] = await db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(screen?.approvedTree).toEqual(FAKE_SCREEN);
  });

  it('refuses an invalid tree with the issue paths', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    const tree = {
      ...FAKE_SCREEN,
      regions: [{ id: 'r1', role: 'form', label: 'x', elements: [{ id: 'e1', kind: 'carousel', text: '' }] }],
    };
    const response = await request(server())
      .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`)
      .send({ tree })
      .expect(400);
    expect(JSON.stringify(response.body)).toContain('tree.regions.0.elements.0.kind');
  });

  it('answers 404 for a screen of another project', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const first = await upload();
    const second = await upload();
    await request(server())
      .put(`/api/projects/${second.projectId}/screens/${first.screenId}/plan`)
      .send({ tree: FAKE_SCREEN })
      .expect(404);
  });
});

describe('ProjectsService.deleteExpired', () => {
  it('deletes expired screens, their files and empty projects', async () => {
    app = await createTestApp({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await upload();
    const [row] = await db
      .update(screens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(screens.id, ids.screenId))
      .returning();
    const config = app.get<Config>(CONFIG);
    const file = join(config.UPLOAD_DIR, row?.filePath ?? 'missing');
    expect(await app.get(ProjectsService).deleteExpired(new Date())).toBeGreaterThanOrEqual(1);
    expect(existsSync(file)).toBe(false);
    expect(await db.select().from(projects).where(eq(projects.id, ids.projectId))).toEqual([]);
  });
});
