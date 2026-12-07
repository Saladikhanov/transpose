import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { projects, screens } from '@transpose/db';
import type { SemanticTree } from '@transpose/events';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FAKE_SCREEN, fakeScreenScript } from '../ai/fake-screen.ts';
import { CONFIG, type Config } from '../config.ts';
import { useApiTests } from './api-test-context.ts';
import { ProjectsService } from './projects.service.ts';
import { eventsOf, fakeAi, PNG } from './test-helpers.ts';

const api = useApiTests();

const filesIn = async (directory: string): Promise<string[]> =>
  (await readdir(directory).catch(() => [])).sort();

describe('POST /api/projects', () => {
  it('stores a PNG and returns the project and screen ids', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const [row] = await api.db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(row).toMatchObject({ projectId: ids.projectId, mimeType: 'image/png' });
    const config = app.get<Config>(CONFIG);
    expect(existsSync(join(config.UPLOAD_DIR, row?.filePath ?? 'missing'))).toBe(true);
  });

  it.each([1, 2, 5])('stores %i screenshots as one flow, in order, with positions from 0', async (count) => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const body = await api.uploadMany(count);
    expect(body.screens.map((screen) => screen.position)).toEqual(Array.from({ length: count }, (_, i) => i));
    const rows = await api.db.select().from(screens).where(eq(screens.projectId, body.projectId));
    expect(rows).toHaveLength(count);
    expect(new Set(rows.map((row) => row.expiresAt.getTime())).size).toBe(1);
    const config = app.get<Config>(CONFIG);
    for (const row of rows) expect(existsSync(join(config.UPLOAD_DIR, row.filePath))).toBe(true);
  });

  it('keeps the order of the files in the positions', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    const response = await request(api.server())
      .post('/api/projects')
      .attach('screenshot', PNG, 'a.png')
      .attach('screenshot', jpeg, 'b.jpg')
      .expect(201);
    const body = response.body as { projectId: string; screens: { screenId: string; position: number }[] };
    const rows = await api.db.select().from(screens).where(eq(screens.projectId, body.projectId));
    const byPosition = [...rows].sort((a, b) => a.position - b.position).map((row) => row.mimeType);
    expect(byPosition).toEqual(['image/png', 'image/jpeg']);
    expect(body.screens.map((screen) => screen.screenId)).toEqual(
      [...rows].sort((a, b) => a.position - b.position).map((row) => row.id),
    );
  });

  it('refuses 6 files with 400 and keeps nothing', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const config = app.get<Config>(CONFIG);
    const before = await filesIn(config.UPLOAD_DIR);
    let upload = request(api.server()).post('/api/projects');
    for (let index = 0; index < 6; index += 1)
      upload = upload.attach('screenshot', PNG, `s${String(index)}.png`);
    const response = await upload.expect(400);
    expect(JSON.stringify(response.body)).toContain('Send 1 to 5 screenshots.');
    expect(await filesIn(config.UPLOAD_DIR)).toEqual(before);
  });

  it('refuses the whole upload when one file is not an image, and keeps no row and no file', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const config = app.get<Config>(CONFIG);
    const before = await filesIn(config.UPLOAD_DIR);
    const projectsBefore = await api.db.select().from(projects);
    const response = await request(api.server())
      .post('/api/projects')
      .attach('screenshot', PNG, 'a.png')
      .attach('screenshot', Buffer.from('%PDF-1.7 content'), 'b.pdf')
      .attach('screenshot', PNG, 'c.png')
      .expect(400);
    expect(JSON.stringify(response.body)).toContain('The file 2 (b.pdf) is not a PNG, JPEG or WebP image.');
    expect(await filesIn(config.UPLOAD_DIR)).toEqual(before);
    expect(await api.db.select().from(projects)).toHaveLength(projectsBefore.length);
  });

  it.each([
    ['a PDF', Buffer.from('%PDF-1.7 content'), 'not a PNG, JPEG or WebP'],
    ['a file over 5 MB', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'larger than 5 MB'],
  ])('refuses %s with 400', async (_name, file, message) => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const response = await request(api.server())
      .post('/api/projects')
      .attach('screenshot', file, 'file.bin')
      .expect(400);
    expect(JSON.stringify(response.body)).toContain(message);
  });

  it('refuses a request with no file', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    await request(api.server()).post('/api/projects').expect(400);
  });
});

describe('POST /api/projects/:id/screens/:id/analyze', () => {
  it('streams regions and elements in order, then the tree, usage and done', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const response = await api
      .analyze(ids)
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
    const [screen] = await api.db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(screen?.semanticTree).toEqual(FAKE_SCREEN);
    const rows = await api.rowsFor(ids.screenId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      step: 'analyze',
      status: 'ok',
      provider: 'fake',
      promptName: 'analyze',
      promptVersion: 'analyze@1,analyze-request@1',
      repairs: 0,
    });
  });

  it('answers 404 before streaming when the screen does not exist', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    await api
      .analyze({ projectId: ids.projectId, screenId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);
  });

  it('repairs an invalid answer once and traces both calls', async () => {
    const invalid: SemanticTree = {
      ...FAKE_SCREEN,
      regions: [
        { id: 'r1', role: 'form', label: 'x', elements: [] },
        { id: 'r1', role: 'form', label: 'y', elements: [] },
      ],
    };
    await api.start({
      ai: fakeAi([{ kind: 'object', partials: [], object: invalid }, fakeScreenScript()]),
    });
    const ids = await api.upload();
    const events = eventsOf(await api.analyze(ids).expect(200));
    expect(events.map((event) => event.type)).toContain('repair.attempt');
    expect(events.at(-3)).toMatchObject({ type: 'screen.done', tree: FAKE_SCREEN });
    expect((await api.rowsFor(ids.screenId)).map((row) => row.repairs)).toEqual([0, 1]);
  });

  it('gives up after 2 repairs with a retryable error and no fallback (plan 004, question 7)', async () => {
    await api.start({ ai: fakeAi([{ kind: 'object', partials: [], object: { screen: {} } }]) });
    const ids = await api.upload();
    const events = eventsOf(await api.analyze(ids).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ type: 'error', retryable: true });
    const rows = await api.rowsFor(ids.screenId);
    expect(rows.map((row) => [row.repairs, row.fallback])).toEqual([
      [0, false],
      [1, false],
      [2, false],
    ]);
  });

  it('retries a busy model twice, then sends a retryable error', async () => {
    await api.start({ ai: fakeAi([{ kind: 'http-error', statusCode: 503 }]) });
    const ids = await api.upload();
    const events = eventsOf(await api.analyze(ids).expect(200));
    expect(events.filter((event) => event.type === 'retry')).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({
      type: 'error',
      retryable: true,
      message: 'The model is busy. Try again in a minute.',
    });
    expect(await api.rowsFor(ids.screenId)).toMatchObject([{ status: 'error', retries: 2 }]);
  }, 15_000);

  it('cancels the model call when the client disconnects', async () => {
    const app = await api.start({ ai: fakeAi([{ kind: 'hang' }]) });
    await app.listen(0);
    const ids = await api.upload();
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
    let rows = await api.rowsFor(ids.screenId);
    for (let tries = 0; rows.length === 0 && tries < 50; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await api.rowsFor(ids.screenId);
    }
    expect(rows).toMatchObject([{ status: 'cancelled' }]);
  });
});

describe('PUT /api/projects/:id/screens/:id/plan', () => {
  it('saves the approved tree', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const response = await request(api.server())
      .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`)
      .send({ tree: FAKE_SCREEN })
      .expect(200);
    expect((response.body as { approvedAt: string }).approvedAt).toMatch(/^\d{4}-/);
    const [screen] = await api.db.select().from(screens).where(eq(screens.id, ids.screenId));
    expect(screen?.approvedTree).toEqual(FAKE_SCREEN);
  });

  it('refuses an invalid tree with the issue paths', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const tree = {
      ...FAKE_SCREEN,
      regions: [{ id: 'r1', role: 'form', label: 'x', elements: [{ id: 'e1', kind: 'carousel', text: '' }] }],
    };
    const response = await request(api.server())
      .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`)
      .send({ tree })
      .expect(400);
    expect(JSON.stringify(response.body)).toContain('tree.regions.0.elements.0.kind');
  });

  it('answers 404 for a screen of another project', async () => {
    await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const first = await api.upload();
    const second = await api.upload();
    await request(api.server())
      .put(`/api/projects/${second.projectId}/screens/${first.screenId}/plan`)
      .send({ tree: FAKE_SCREEN })
      .expect(404);
  });
});

describe('ProjectsService.deleteExpired', () => {
  it('deletes expired screens, their files and empty projects', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    // Why: dates in 2000 delete only this test's row, not expired rows of the shared dev database.
    const [row] = await api.db
      .update(screens)
      .set({ expiresAt: new Date('2000-01-01T00:00:00Z') })
      .where(eq(screens.id, ids.screenId))
      .returning();
    const file = join(app.get<Config>(CONFIG).UPLOAD_DIR, row?.filePath ?? 'missing');
    expect(await app.get(ProjectsService).deleteExpired(new Date('2000-01-02T00:00:00Z'))).toBe(1);
    expect(existsSync(file)).toBe(false);
    expect(await api.db.select().from(projects).where(eq(projects.id, ids.projectId))).toEqual([]);
  });
});
