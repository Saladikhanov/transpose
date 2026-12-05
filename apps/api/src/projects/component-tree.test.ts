import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FAKE_MAP_TREE } from '../ai/fake-map.ts';
import { useApiTests } from './api-test-context.ts';
import { answer, editHelpers } from './edit-test-helpers.ts';
import { fakeAi } from './test-helpers.ts';

const api = useApiTests();
const { builtScreen, savedTree } = editHelpers(api);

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
