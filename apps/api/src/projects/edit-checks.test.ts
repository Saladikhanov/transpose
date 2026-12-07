import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  FakeProvider,
  loadPrompt,
  renderPrompt,
  type FakeReply,
  type StructuredRequest,
} from '@transpose/ai';
import { describe, expect, it } from 'vitest';
import { fakeEditReply } from '../ai/fake-edit.ts';
import { FAKE_MAP_TREE } from '../ai/fake-map.ts';
import { useApiTests } from './api-test-context.ts';
import { answer, ASK, BUTTON, editHelpers } from './edit-test-helpers.ts';
import { eventsOf, fakeAi } from './test-helpers.ts';

const api = useApiTests();
const { builtScreen, savedTree } = editHelpers(api);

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
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e', links: 'l' } } });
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
    await api.start({ ai: { provider, models: { analyze: 'a', map: 'm', edit: 'e', links: 'l' } } });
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
