import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import type { Manifest } from '@transpose/manifest';
import { validateTree } from '@transpose/manifest';
import { parsePartialJson } from 'ai';
import { describe, expect, it } from 'vitest';
import { PartialTrees, pruneToComplete } from './partial-tree.ts';

const manifest = manifestJson as unknown as Manifest;

const FULL = {
  component: 'Centered',
  props: { width: 'md' },
  children: [
    {
      component: 'Stack',
      props: { gap: '6' },
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
        { component: 'Text', props: { tone: 'muted' }, children: ['Use the email you signed up with.'] },
        {
          component: 'FormField',
          props: { label: 'Email' },
          children: [{ component: 'Input', props: { type: 'email', name: 'email' } }],
        },
        { component: 'Checkbox', props: { label: 'Keep me signed in' } },
        { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
      ],
    },
  ],
};

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return (value as unknown[]).flatMap(strings);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(strings);
  return [];
}

async function partialsOf(tree: unknown): Promise<unknown[]> {
  const text = JSON.stringify(tree);
  const partials: unknown[] = [];
  for (let end = 1; end <= text.length; end += 1)
    partials.push((await parsePartialJson(text.slice(0, end))).value);
  return partials;
}

describe('the test tree', () => {
  it('is valid, so the tests below mean something', () => {
    expect(validateTree(FULL, manifest).ok).toBe(true);
  });
});

describe('pruneToComplete', () => {
  it('drops the last item of a list while it is written, and keeps the complete ones', () => {
    const partial = {
      component: 'Stack',
      props: { gap: '4' },
      children: [
        { component: 'Text', children: ['One'] },
        { component: 'Text', children: ['Tw'] },
      ],
    };
    expect(pruneToComplete(partial)).toEqual({
      component: 'Stack',
      props: { gap: '4' },
      children: [
        { component: 'Text', children: ['One'] },
        { component: 'Text', children: [] },
      ],
    });
  });

  it('keeps complete parts inside the item that is still open', () => {
    const partial = {
      component: 'Stack',
      children: [
        {
          component: 'Panel',
          props: { title: 'A' },
          children: [{ component: 'Text', children: ['x'] }, 'cut'],
        },
      ],
    };
    const pruned = pruneToComplete(partial) as { children: { children: unknown[] }[] };
    expect(pruned.children[0]?.children).toEqual([{ component: 'Text', children: ['x'] }]);
  });

  it('drops open props, a leaf without children, a bare string and a non-object', () => {
    expect(pruneToComplete({ component: 'Stack', props: { gap: '4' } })).toBeUndefined();
    expect(pruneToComplete({ component: 'Stack', children: [], props: { gap: '4' } })).toEqual({
      component: 'Stack',
      children: [],
    });
    expect(pruneToComplete('Stack')).toBeUndefined();
    expect(pruneToComplete(null)).toBeUndefined();
    expect(pruneToComplete([])).toBeUndefined();
  });

  it('treats the last slot as open and the earlier slots as complete', () => {
    const partial = {
      component: 'Panel',
      slots: {
        actions: [{ component: 'Button', children: ['Save'] }],
        other: [{ component: 'Button', children: ['Ca'] }],
      },
    };
    const pruned = pruneToComplete(partial) as { slots: Record<string, unknown[]> };
    expect(pruned.slots['actions']).toHaveLength(1);
    expect(pruned.slots['other']).toEqual([{ component: 'Button', children: [] }]);
  });
});

describe('PartialTrees', () => {
  it('sends only valid trees, never a cut text, and grows toward the full tree', async () => {
    const trees = new PartialTrees(manifest, () => 0, 0);
    const sent: unknown[] = [];
    for (const partial of await partialsOf(FULL)) {
      const tree = trees.next(partial);
      if (tree !== undefined) sent.push(tree);
    }
    const allowed = new Set(strings(FULL));
    expect(sent.length).toBeGreaterThanOrEqual(3);
    for (const tree of sent) {
      expect(validateTree(tree, manifest).ok).toBe(true);
      expect(strings(tree).every((text) => allowed.has(text))).toBe(true);
    }
    expect(strings(sent.at(-1)).length).toBeGreaterThan(strings(sent[0]).length);
  });

  it('does not send the same tree twice', () => {
    const trees = new PartialTrees(manifest, () => 0, 0);
    const partial = {
      component: 'Stack',
      children: [{ component: 'Text', children: ['A'] }, { component: 'Te' }],
    };
    expect(trees.next(partial)).toBeDefined();
    expect(trees.next(partial)).toBeUndefined();
  });

  it('sends at most one tree in each time gap', () => {
    let time = 0;
    const trees = new PartialTrees(manifest, () => time, 150);
    const one = {
      component: 'Stack',
      children: [{ component: 'Text', children: ['A'] }, { component: 'T' }],
    };
    const two = {
      component: 'Stack',
      children: [
        { component: 'Text', children: ['A'] },
        { component: 'Text', children: ['B'] },
        { component: 'T' },
      ],
    };
    expect(trees.next(one)).toBeDefined();
    time = 100;
    expect(trees.next(two)).toBeUndefined();
    time = 200;
    expect(trees.next(two)).toBeDefined();
  });
});
