import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { FakeProvider, type AiSetup, type FakeReply, type StructuredRequest } from '@transpose/ai';
import { screens } from '@transpose/db';
import { validateTree } from '@transpose/manifest';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { fakeMapReply, FAKE_MAP_TREE } from '../ai/fake-map.ts';
import { MANIFEST } from '../ai/manifest.ts';
import { useApiTests } from './api-test-context.ts';
import { eventsOf, fakeAi } from './test-helpers.ts';

const api = useApiTests();

const wrong = (variant: string): FakeReply => ({
  kind: 'object',
  partials: [],
  object: { component: 'Button', props: { variant }, children: ['Continue'] },
});

async function savedTree(screenId: string): Promise<unknown> {
  const [row] = await api.db
    .select({ tree: screens.componentTree })
    .from(screens)
    .where(eq(screens.id, screenId));
  return row?.tree;
}

describe('the fake map tree', () => {
  it('is valid against the real manifest, so the tests below mean something', () => {
    expect(validateTree(FAKE_MAP_TREE, MANIFEST).ok).toBe(true);
  });
});

describe('POST /api/projects/:id/screens/:id/map', () => {
  it('answers 409 when no plan is approved, and 404 for a screen that does not exist', async () => {
    await api.start({ ai: fakeAi([fakeMapReply()]) });
    const ids = await api.upload();
    const response = await api.map(ids).expect(409);
    expect(JSON.stringify(response.body)).toContain('Approve the plan');
    await api.map({ projectId: ids.projectId, screenId: '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e' }).expect(404);
  });

  it('streams the lookups, valid partial trees, the final tree, usage and done, and saves the tree', async () => {
    await api.start({ ai: fakeAi([fakeMapReply()], 160) });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(
      await api
        .map(ids)
        .expect(200)
        .expect('content-type', /text\/event-stream/),
    );
    expect(events.map((event) => event.id)).toEqual(events.map((_, index) => index));
    const types = events.map((event) => event.type);
    expect(types.slice(0, 2)).toEqual(['step.started', 'screen.started']);
    expect(types.filter((type) => type === 'tool.called')).toHaveLength(3);
    expect(types.slice(-3)).toEqual(['map.done', 'usage', 'done']);
    expect(types.indexOf('tool.called')).toBeLessThan(types.indexOf('map.partial'));
    expect(events.find((event) => event.type === 'tool.called')).toMatchObject({
      name: 'getComponentDocs',
      input: 'Centered',
    });

    const partials = events.flatMap((event) => (event.type === 'map.partial' ? [event.tree] : []));
    expect(partials.length).toBeGreaterThanOrEqual(2);
    for (const tree of partials) expect(validateTree(tree, MANIFEST).ok).toBe(true);

    const done = events.find((event) => event.type === 'map.done');
    expect(done).toMatchObject({ fallback: false, tree: FAKE_MAP_TREE });
    expect(await savedTree(ids.screenId)).toEqual(FAKE_MAP_TREE);

    const rows = await api.rowsFor(ids.screenId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      step: 'map',
      status: 'ok',
      promptName: 'map',
      promptVersion: 'map@1,map-request@1',
      model: 'fake-map',
      toolCalls: 3,
      repairs: 0,
      fallback: false,
    });
  }, 20_000);

  it('repairs a tree that the manifest refuses, without tools, and sends the errors and the plan', async () => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request, call) => {
      seen.push(request);
      return call === 0 ? wrong('huge') : fakeMapReply();
    });
    const ai: AiSetup = {
      provider,
      models: { analyze: 'fake-analyze', map: 'fake-map', edit: 'fake-edit', links: 'fake-links' },
    };
    await api.start({ ai });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(await api.map(ids).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(1);
    expect(events.find((event) => event.type === 'map.done')).toMatchObject({ fallback: false });

    expect(seen).toHaveLength(2);
    expect(seen[0]?.tools).toBeDefined();
    expect(seen[1]?.tools).toBeUndefined();
    expect(seen[1]?.prompt).toContain('variant');
    expect(seen[1]?.prompt).toContain('Keep me signed in');

    expect(
      (await api.rowsFor(ids.screenId)).map((row) => [row.promptName, row.repairs, row.fallback]),
    ).toEqual([
      ['map', 0, false],
      ['map-repair', 1, false],
    ]);
  });

  it('keeps the last tree and sets fallback after 2 failed repairs', async () => {
    await api.start({ ai: fakeAi([wrong('huge')]) });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(await api.map(ids).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(2);
    expect(events.find((event) => event.type === 'map.done')).toMatchObject({ fallback: true });
    expect(events.at(-1)).toMatchObject({ type: 'done' });
    expect(await savedTree(ids.screenId)).toMatchObject({ component: 'Button' });
    expect((await api.rowsFor(ids.screenId)).map((row) => [row.repairs, row.fallback])).toEqual([
      [0, false],
      [1, false],
      [2, true],
    ]);
  });

  it('keeps the last answer that was a tree when the last repair is cut text', async () => {
    await api.start({
      ai: fakeAi([
        wrong('huge'),
        wrong('enormous'),
        { kind: 'object', partials: [], object: '{"component":"Bu' },
      ]),
    });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(await api.map(ids).expect(200));
    expect(events.find((event) => event.type === 'map.done')).toMatchObject({
      fallback: true,
      tree: { props: { variant: 'enormous' } },
    });
    expect(await savedTree(ids.screenId)).toMatchObject({ props: { variant: 'enormous' } });
    expect((await api.rowsFor(ids.screenId)).map((row) => [row.repairs, row.fallback])).toEqual([
      [0, false],
      [1, true],
      [2, false],
    ]);
  });

  it('ends with a retryable error when the answer is not a tree after 2 repairs', async () => {
    await api.start({ ai: fakeAi([{ kind: 'object', partials: [], object: 'not json at all' }]) });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(await api.map(ids).expect(200));
    expect(events.at(-1)).toMatchObject({ type: 'error', retryable: true });
    expect(events.some((event) => event.type === 'map.done')).toBe(false);
    expect(await savedTree(ids.screenId)).toBeNull();
    expect((await api.rowsFor(ids.screenId)).every((row) => !row.fallback)).toBe(true);
  });

  it('sends a retryable timeout error when the model does not answer in time', async () => {
    await api.start({ env: { AI_TIMEOUT_MAP_MS: '1000' }, ai: fakeAi([{ kind: 'hang' }]) });
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const events = eventsOf(await api.map(ids).expect(200));
    expect(events.at(-1)).toMatchObject({
      type: 'error',
      retryable: true,
      message: 'The model did not answer in time. Try again.',
    });
    expect(await api.rowsFor(ids.screenId)).toMatchObject([{ step: 'map', status: 'timeout' }]);
  });

  it('cancels during the tool loop, keeps the tool calls in the row, and saves no tree', async () => {
    const app = await api.start({ ai: fakeAi([fakeMapReply()], 400) });
    await app.listen(0);
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const client = new AbortController();
    const response = await fetch(
      `http://localhost:${String(port)}/api/projects/${ids.projectId}/screens/${ids.screenId}/map`,
      { method: 'POST', signal: client.signal },
    );
    const reader = response.body?.getReader();
    let text = '';
    while (!text.includes('tool.called')) {
      const chunk = await reader?.read();
      if (chunk === undefined || chunk.done) break;
      text += new TextDecoder().decode(chunk.value);
    }
    client.abort();
    let rows = await api.rowsFor(ids.screenId);
    for (let tries = 0; rows.length === 0 && tries < 50; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await api.rowsFor(ids.screenId);
    }
    expect(rows).toMatchObject([{ step: 'map', status: 'cancelled' }]);
    expect(rows[0]?.toolCalls).toBeGreaterThanOrEqual(1);
    expect(await savedTree(ids.screenId)).toBeNull();
  }, 20_000);

  it('cancels the model call when the client disconnects', async () => {
    const app = await api.start({ ai: fakeAi([{ kind: 'hang' }]) });
    await app.listen(0);
    const ids = await api.upload();
    await api.approve(ids).expect(200);
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const client = new AbortController();
    const response = await fetch(
      `http://localhost:${String(port)}/api/projects/${ids.projectId}/screens/${ids.screenId}/map`,
      { method: 'POST', signal: client.signal },
    );
    await response.body?.getReader().read();
    client.abort();
    let rows = await api.rowsFor(ids.screenId);
    for (let tries = 0; rows.length === 0 && tries < 50; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await api.rowsFor(ids.screenId);
    }
    expect(rows).toMatchObject([{ step: 'map', status: 'cancelled' }]);
  });
});
