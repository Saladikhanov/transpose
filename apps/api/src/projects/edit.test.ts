import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  FakeProvider,
  loadPrompt,
  renderPrompt,
  type AiSetup,
  type FakeReply,
  type StructuredRequest,
} from '@transpose/ai';
import { screens } from '@transpose/db';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { fakeEditReply } from '../ai/fake-edit.ts';
import { FAKE_MAP_TREE } from '../ai/fake-map.ts';
import { useApiTests } from './api-test-context.ts';
import { eventsOf, fakeAi } from './test-helpers.ts';

const api = useApiTests();

const BUTTON = '/children/0/children/4';
const FIELD = '/children/0/children/2';
const ASK = { path: BUTTON, instruction: 'Make this button secondary' };

const answer = (patch: object[], summary = 'Change the button.'): FakeReply => ({
  kind: 'object',
  partials: [],
  object: { summary, patch },
});

async function builtScreen() {
  const ids = await api.upload();
  await api.seedTree(ids.screenId, FAKE_MAP_TREE);
  return ids;
}

async function savedTree(screenId: string): Promise<unknown> {
  const [row] = await api.db
    .select({ tree: screens.componentTree })
    .from(screens)
    .where(eq(screens.id, screenId));
  return row?.tree;
}

describe('POST /api/projects/:id/screens/:id/edit', () => {
  it('answers 409 before Map built a tree, 404 for a missing screen, and 400 for a bad body or path', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const empty = await api.upload();
    expect(JSON.stringify((await api.edit(empty, ASK).expect(409)).body)).toContain('Build the screen');
    const ids = await builtScreen();
    await api
      .edit({ projectId: ids.projectId, screenId: '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e' }, ASK)
      .expect(404);
    await api.edit(ids, { path: BUTTON }).expect(400);
    await api.edit(ids, { path: BUTTON, instruction: '   ' }).expect(400);
    await api.edit(ids, { path: BUTTON, instruction: 'x', extra: 1 }).expect(400);
    for (const path of [
      '/children/9',
      'children/0',
      '/children/0/props',
      '/children/0/children/4/children/0',
    ]) {
      const response = await api.edit(ids, { path, instruction: 'Change it' }).expect(400);
      expect(JSON.stringify(response.body)).toContain('not in the screen');
    }
  });

  it('streams the lookup, one proposed patch, usage and done, and does not change the saved tree', async () => {
    await api.start({
      ai: fakeAi([
        fakeEditReply(`selected element: ${BUTTON} (an empty path\n\nThe instruction:\n\nMake it secondary`),
      ]),
    });
    const ids = await builtScreen();
    const events = eventsOf(
      await api
        .edit(ids, ASK)
        .expect(200)
        .expect('content-type', /text\/event-stream/),
    );
    expect(events.map((event) => event.id)).toEqual(events.map((_, index) => index));
    expect(events.map((event) => event.type)).toEqual([
      'step.started',
      'screen.started',
      'tool.called',
      'patch.proposed',
      'usage',
      'done',
    ]);
    expect(events[0]).toMatchObject({ step: 'edit' });
    expect(events.find((event) => event.type === 'patch.proposed')).toMatchObject({
      summary: 'Make the selected button secondary.',
      patch: [{ op: 'add', path: `${BUTTON}/props/variant`, value: 'secondary' }],
    });
    expect(await savedTree(ids.screenId)).toEqual(FAKE_MAP_TREE);
    const rows = await api.rowsFor(ids.screenId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      step: 'edit',
      status: 'ok',
      promptName: 'edit',
      promptVersion: 'edit@1,edit-request@1',
      model: 'fake-edit',
      toolCalls: 1,
      repairs: 0,
      fallback: false,
    });
  });

  it('gives the model the whole tree, the selected path, the selected node and the instruction', async () => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request) => {
      seen.push(request);
      return answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'secondary' }]);
    });
    const ai: AiSetup = { provider, models: { analyze: 'a', map: 'm', edit: 'e' } };
    await api.start({ ai });
    const ids = await builtScreen();
    await api.edit(ids, ASK).expect(200);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.tools).toBeDefined();
    expect(seen[0]?.model).toBe('e');
    expect(seen[0]?.prompt).toContain('Keep me signed in');
    expect(seen[0]?.prompt).toContain(BUTTON);
    const selectedNode = /The selected element:\n\n(.*)\n/.exec(seen[0]?.prompt ?? '')?.[1] ?? '';
    expect(JSON.parse(selectedNode)).toEqual({
      component: 'Button',
      props: { variant: 'primary' },
      children: ['Continue'],
    });
    expect(seen[0]?.prompt).toContain('Make this button secondary');
  });

  it('repairs a patch that leaves the selected element, without tools, and says why', async () => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request, call) => {
      seen.push(request);
      return call === 0
        ? answer([{ op: 'add', path: `${FIELD}/props/disabled`, value: true }])
        : answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'secondary' }]);
    });
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e' } } });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(1);
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(true);
    expect(seen[1]?.tools).toBeUndefined();
    expect(seen[1]?.prompt).toContain('outside the selected element');
    expect(seen[1]?.prompt).toContain('Operation 1');
    expect((await api.rowsFor(ids.screenId)).map((row) => [row.promptName, row.repairs])).toEqual([
      ['edit', 0],
      ['edit-repair', 1],
    ]);
  });

  it.each([
    [
      'a patch that makes the tree invalid',
      [{ op: 'add', path: `${BUTTON}/props/variant`, value: 'huge' }],
      'The tree after the patch',
    ],
    [
      'a patch that cannot be applied',
      [{ op: 'remove', path: `${BUTTON}/props/nope` }],
      'no value at this path',
    ],
    ['a move', [{ op: 'move', from: BUTTON, path: FIELD }], 'patch:'],
  ])('repairs %s', async (_name, bad, reason) => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request, call) => {
      seen.push(request);
      return call === 0
        ? answer(bad)
        : answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' }]);
    });
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e' } } });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(true);
    expect(seen[1]?.prompt).toContain(reason);
  });

  it('repairs an answer with no summary, and an answer that is not JSON', async () => {
    const good = answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' }]);
    await api.start({
      ai: fakeAi([
        { kind: 'object', partials: [], object: { patch: [] } },
        { kind: 'object', partials: [], object: 'text' },
        good,
      ]),
    });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(2);
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(true);
  });

  it('ends with a retryable error after 2 failed repairs, with no patch and no fallback', async () => {
    await api.start({ ai: fakeAi([answer([{ op: 'add', path: `${FIELD}/props/disabled`, value: true }])]) });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.at(-1)).toMatchObject({ type: 'error', retryable: true });
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(false);
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(2);
    expect((await api.rowsFor(ids.screenId)).map((row) => [row.repairs, row.fallback])).toEqual([
      [0, false],
      [1, false],
      [2, false],
    ]);
    expect(await savedTree(ids.screenId)).toEqual(FAKE_MAP_TREE);
  });

  it('allows an add of a new element next to the selected one', async () => {
    await api.start({
      ai: fakeAi([
        fakeEditReply(`selected element: ${FIELD} (an empty path\n\nThe instruction:\n\nAdd a phone field`),
      ]),
    });
    const ids = await builtScreen();
    const events = eventsOf(
      await api.edit(ids, { path: FIELD, instruction: 'Add a phone field below' }).expect(200),
    );
    expect(events.find((event) => event.type === 'patch.proposed')).toMatchObject({
      patch: [{ op: 'add', path: '/children/0/children/3' }],
    });
  });

  it('sends a retryable timeout error when the model does not answer in time', async () => {
    await api.start({ env: { AI_TIMEOUT_MS: '1000' }, ai: fakeAi([{ kind: 'hang' }]) });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.at(-1)).toMatchObject({
      type: 'error',
      retryable: true,
      message: 'The model did not answer in time. Try again.',
    });
    expect(await api.rowsFor(ids.screenId)).toMatchObject([{ step: 'edit', status: 'timeout' }]);
  });
});

describe('edit, more cases', () => {
  const heading = (level: number) => ({ component: 'Heading', props: { level }, children: ['Sign in'] });

  it('edits a valid element of a tree that Map ended with fallback, because the patch adds no new problem', async () => {
    await api.start({
      ai: fakeAi([answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'secondary' }])]),
    });
    const ids = await api.upload();
    const broken = structuredClone(FAKE_MAP_TREE);
    broken.children[0]?.children.splice(0, 1, heading(9) as never);
    await api.seedTree(ids.screenId, broken);
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.filter((event) => event.type === 'repair.attempt')).toHaveLength(0);
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(true);
  });

  it('refuses a patch that adds a problem to a tree that has one already', async () => {
    await api.start({
      ai: fakeAi([answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'huge' }])]),
    });
    const ids = await api.upload();
    const broken = structuredClone(FAKE_MAP_TREE);
    broken.children[0]?.children.splice(0, 1, heading(9) as never);
    await api.seedTree(ids.screenId, broken);
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.at(-1)).toMatchObject({ type: 'error' });
  });

  it('refuses a patch that changes nothing, and names the path of a problem as a JSON Pointer', async () => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request, call) => {
      seen.push(request);
      return call === 0
        ? answer([{ op: 'replace', path: `${BUTTON}/props/variant`, value: 'primary' }])
        : answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'huge' }]);
    });
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e' } } });
    const ids = await builtScreen();
    await api.edit(ids, ASK).expect(200);
    expect(seen[1]?.prompt).toContain('changes nothing');
    expect(seen).toHaveLength(3);
    expect(seen[2]?.prompt).toContain(`The tree after the patch, ${BUTTON}/props/variant`);
  });

  it.each([
    ['a summary with a line break', { summary: 'One\nTwo', patch: [] }, 'one line'],
    ['a summary that is too long', { summary: 'x'.repeat(301), patch: [] }, 'at most 300'],
    ['no summary', { patch: [] }, 'summary'],
    ['an answer that is not an object', ['x'], 'patch'],
  ])('repairs %s', async (_name, object, reason) => {
    const seen: StructuredRequest[] = [];
    const provider = new FakeProvider((request, call) => {
      seen.push(request);
      return call === 0
        ? { kind: 'object', partials: [], object }
        : answer([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' }]);
    });
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e' } } });
    const ids = await builtScreen();
    const events = eventsOf(await api.edit(ids, ASK).expect(200));
    expect(events.some((event) => event.type === 'patch.proposed')).toBe(true);
    expect(seen[1]?.prompt).toContain(reason);
  });

  it('cancels during the tool loop, keeps the tool calls in the row, and changes nothing', async () => {
    const slow: FakeReply = {
      kind: 'object',
      partials: [],
      object: {
        summary: 'Change the button.',
        patch: [{ op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' }],
      },
      toolCalls: ['Button', 'FormField', 'Input'].map((name) => ({
        name: 'getComponentDocs',
        input: { name },
      })),
    };
    const app = await api.start({ ai: fakeAi([slow], 400) });
    await app.listen(0);
    const ids = await builtScreen();
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const client = new AbortController();
    const response = await fetch(
      `http://localhost:${String(port)}/api/projects/${ids.projectId}/screens/${ids.screenId}/edit`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ASK),
        signal: client.signal,
      },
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
    expect(rows).toMatchObject([{ step: 'edit', status: 'cancelled' }]);
    expect(rows[0]?.toolCalls).toBeGreaterThanOrEqual(1);
    expect(await savedTree(ids.screenId)).toEqual(FAKE_MAP_TREE);
  }, 20_000);
});

describe('the fake edit script, with the real prompts', () => {
  const instructionIn = (text: string) =>
    renderPrompt(loadPrompt('edit-request'), { tree: '{}', path: BUTTON, node: '{}', instruction: text });
  const repairFor = (text: string) =>
    renderPrompt(loadPrompt('edit-repair'), {
      tree: '{}',
      path: BUTTON,
      instruction: text,
      previous: '{}',
      errors: 'x',
    });

  it.each([
    ['the first request', instructionIn],
    ['a repair request', repairFor],
  ])('finds the path and the instruction in %s', (_name, render) => {
    const reply = fakeEditReply(render('Make this secondary'));
    expect(reply).toMatchObject({
      object: { patch: [{ op: 'add', path: `${BUTTON}/props/variant`, value: 'secondary' }] },
    });
    expect(fakeEditReply(render('Remove this'))).toMatchObject({
      object: { patch: [{ op: 'remove', path: BUTTON }] },
    });
    expect(fakeEditReply(render('Add a phone field'))).toMatchObject({
      object: { patch: [{ op: 'add', path: '/children/0/children/5' }] },
    });
  });
});

describe('PUT /api/projects/:id/screens/:id/component-tree', () => {
  it('saves a valid tree', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const ids = await builtScreen();
    const next = structuredClone(FAKE_MAP_TREE);
    next.children[0]?.children.splice(4, 1);
    await api.saveTree(ids, next).expect(200);
    expect(await savedTree(ids.screenId)).toEqual(next);
  });

  it('refuses a tree that does not match the manifest, names each problem, and keeps the saved tree', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const ids = await builtScreen();
    const bad = { component: 'Button', props: { variant: 'huge' }, children: ['Go'] };
    const response = await api.saveTree(ids, bad).expect(400);
    expect(JSON.stringify(response.body)).toContain('variant');
    expect(await savedTree(ids.screenId)).toEqual(FAKE_MAP_TREE);
  });

  it('answers 409 before Map built a tree, 404 for a missing screen, and 400 for a body that is not { tree }', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const empty = await api.upload();
    await api.saveTree(empty, FAKE_MAP_TREE).expect(409);
    const ids = await builtScreen();
    await api
      .saveTree({ projectId: ids.projectId, screenId: '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e' }, FAKE_MAP_TREE)
      .expect(404);
    await api.saveTree(ids, undefined).expect(400);
  });

  it('answers 400, not 500, for a body that is nested too deep', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const ids = await builtScreen();
    const deep = `${'['.repeat(40_000)}${']'.repeat(40_000)}`;
    const response = await request(api.server())
      .put(`/api/projects/${ids.projectId}/screens/${ids.screenId}/component-tree`)
      .set('content-type', 'application/json')
      .send(`{"tree":${deep}}`);
    expect(response.status).toBe(400);
  });

  it('caps the list of problems', async () => {
    await api.start({ ai: fakeAi([answer([])]) });
    const ids = await builtScreen();
    const bad = { component: 'Stack', children: Array.from({ length: 40 }, () => ({ component: 'Nope' })) };
    const response = await api.saveTree(ids, bad).expect(400);
    const issues = (response.body as { issues: string[] }).issues;
    expect(issues).toHaveLength(31);
    expect(issues.at(-1)).toBe('and 10 more problems.');
  });
});
