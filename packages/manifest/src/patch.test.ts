import { describe, expect, it } from 'vitest';
import { outlineOf } from './outline.ts';
import { describePatch } from './patch-describe.ts';
import { applyPatch, parsePointer, patchSchema, patchScopeErrors, valueAtPointer } from './patch.ts';
import { loadManifest } from './test-manifest.ts';
import { validateTree } from './validate.ts';

const manifest = loadManifest();

const tree = {
  component: 'Centered',
  children: [
    {
      component: 'Stack',
      props: { gap: '6' },
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
        {
          component: 'FormField',
          props: { label: 'Email' },
          children: [{ component: 'Input', props: { type: 'email' } }],
        },
        { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
      ],
    },
  ],
};
const BUTTON = '/children/0/children/2';
const FIELD = '/children/0/children/1';

const apply = (patch: unknown, input: unknown = tree) => applyPatch(input, patchSchema.parse(patch));

describe('patchSchema', () => {
  it('accepts add, replace and remove', () => {
    expect(
      patchSchema.safeParse([
        { op: 'add', path: '/a', value: 1 },
        { op: 'replace', path: '/a', value: { b: [1, 'x', null] } },
        { op: 'remove', path: '/a' },
      ]).success,
    ).toBe(true);
  });

  it('refuses move, copy and test, a path with no slash, extra keys, no operations and too many', () => {
    for (const bad of [
      [{ op: 'move', from: '/a', path: '/b' }],
      [{ op: 'copy', from: '/a', path: '/b' }],
      [{ op: 'test', path: '/a', value: 1 }],
      [{ op: 'remove', path: 'a' }],
      [{ op: 'remove', path: '/a', value: 1 }],
      [{ op: 'add', path: '/a' }],
      [],
      Array.from({ length: 21 }, () => ({ op: 'remove', path: '/a' })),
    ]) {
      expect(patchSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('parsePointer', () => {
  it('splits and unescapes keys, and refuses a bad escape', () => {
    expect(parsePointer('/a/b~1c/d~0e')).toEqual(['a', 'b/c', 'd~e']);
    expect(parsePointer('/')).toEqual(['']);
    expect(parsePointer('a')).toBeUndefined();
    expect(parsePointer('/a~2')).toBeUndefined();
  });
});

describe('applyPatch', () => {
  it('replaces a prop value and does not change the input', () => {
    const before = structuredClone(tree);
    const result = apply([{ op: 'replace', path: `${BUTTON}/props/variant`, value: 'secondary' }]);
    expect(result.ok).toBe(true);
    expect(valueAtPointer(result.ok ? result.tree : undefined, `${BUTTON}/props/variant`)).toBe('secondary');
    expect(tree).toEqual(before);
  });

  it('adds a prop that is not there, and a node at an index and at the end of a list', () => {
    const phone = { component: 'FormField', props: { label: 'Phone' }, children: [{ component: 'Input' }] };
    const result = apply([
      { op: 'add', path: `${BUTTON}/props/disabled`, value: true },
      { op: 'add', path: '/children/0/children/2', value: phone },
      { op: 'add', path: '/children/0/children/-', value: { component: 'Text', children: ['End'] } },
    ]);
    if (!result.ok) throw new Error(result.error);
    const list = valueAtPointer(result.tree, '/children/0/children') as { component: string }[];
    expect(list.map((node) => node.component)).toEqual([
      'Heading',
      'FormField',
      'FormField',
      'Button',
      'Text',
    ]);
    expect(valueAtPointer(result.tree, '/children/0/children/3/props/disabled')).toBe(true);
  });

  it('removes a node from a list and a prop from an object', () => {
    const result = apply([
      { op: 'remove', path: `${BUTTON}/props/variant` },
      { op: 'remove', path: FIELD },
    ]);
    if (!result.ok) throw new Error(result.error);
    const list = valueAtPointer(result.tree, '/children/0/children') as { component: string }[];
    expect(list.map((node) => node.component)).toEqual(['Heading', 'Button']);
    expect(valueAtPointer(result.tree, '/children/0/children/1/props')).toEqual({});
  });

  it('copies the value in the patch, so the tree does not share it with the patch', () => {
    const value = { component: 'Text', children: ['A'] };
    const patch = patchSchema.parse([{ op: 'add', path: '/children/-', value }]);
    const result = applyPatch(tree, patch);
    value.children[0] = 'changed';
    expect(valueAtPointer(result.ok ? result.tree : undefined, '/children/1/children/0')).toBe('A');
  });

  it.each([
    [
      'a path that does not exist',
      [{ op: 'replace', path: '/children/9/props/x', value: 1 }],
      'does not exist',
    ],
    [
      'a replace of a missing key',
      [{ op: 'replace', path: `${BUTTON}/props/nope`, value: 1 }],
      'no value at this path',
    ],
    ['a remove of a missing key', [{ op: 'remove', path: `${BUTTON}/props/nope` }], 'no value at this path'],
    ['an index out of range', [{ op: 'replace', path: '/children/0/children/7', value: 1 }], 'out of range'],
    ['an add past the end', [{ op: 'add', path: '/children/0/children/9', value: 1 }], 'out of range'],
    [
      'an index that is not a number',
      [{ op: 'add', path: '/children/0/children/x', value: 1 }],
      'not a number',
    ],
    ['a path through a text', [{ op: 'add', path: `${BUTTON}/children/0/x`, value: 1 }], 'no children'],
    ['a bad escape', [{ op: 'add', path: '/a~2', value: 1 }], 'not a valid JSON Pointer'],
    ['a forbidden key', [{ op: 'add', path: '/__proto__/polluted', value: 1 }], 'not allowed'],
    [
      'a forbidden key at the end',
      [{ op: 'add', path: `${BUTTON}/props/constructor`, value: 1 }],
      'not allowed',
    ],
  ])('refuses %s, and names the operation', (_name, patch, reason) => {
    const result = apply(patch);
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? '' : result.error).toContain(reason);
    expect(result.ok ? '' : result.error).toMatch(/^Operation 1 \(/);
  });

  it('does not pollute Object.prototype', () => {
    apply([{ op: 'add', path: '/__proto__/polluted', value: 1 }]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('stops at the first operation that fails and reports its number', () => {
    const result = apply([
      { op: 'replace', path: `${BUTTON}/props/variant`, value: 'ghost' },
      { op: 'remove', path: '/children/9' },
    ]);
    expect(result.ok ? '' : result.error).toMatch(/^Operation 2 /);
  });

  it('can make a tree that validateTree refuses, so callers must check it', () => {
    const result = apply([{ op: 'replace', path: `${BUTTON}/props/variant`, value: 'huge' }]);
    expect(result.ok && validateTree(result.tree, manifest).ok).toBe(false);
  });
});

describe('patchScopeErrors', () => {
  const patch = (...operations: object[]) => patchSchema.parse(operations);

  it('allows the selected node, a path inside it, and the whole tree for the root', () => {
    expect(
      patchScopeErrors(patch({ op: 'replace', path: `${BUTTON}/props/variant`, value: 'ghost' }), BUTTON),
    ).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: BUTTON }), BUTTON)).toEqual([]);
    expect(
      patchScopeErrors(patch({ op: 'replace', path: BUTTON, value: { component: 'Button' } }), BUTTON),
    ).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: FIELD }), '')).toEqual([]);
  });

  it('allows an add of a new element next to the selected one, and nothing else outside', () => {
    const node = { component: 'Text' };
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/0/children/2', value: node }), FIELD),
    ).toEqual([]);
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/0/children/-', value: node }), FIELD),
    ).toEqual([]);
  });

  it('refuses a change to another node, a remove or replace of a sibling, and an add that is deeper or higher', () => {
    const node = { component: 'Text' };
    const errors = patchScopeErrors(
      patch(
        { op: 'replace', path: `${BUTTON}/props/variant`, value: 'ghost' },
        { op: 'remove', path: BUTTON },
        { op: 'replace', path: '/children/0/children/0', value: node },
        { op: 'add', path: '/children/0/children/0/children/-', value: 'x' },
        { op: 'add', path: '/children/-', value: node },
      ),
      FIELD,
    );
    expect(errors).toHaveLength(5);
    expect(errors[0]).toMatch(/^Operation 1 .*outside the selected element/);
  });
});

describe('describePatch', () => {
  const lines = (patch: unknown, input: unknown = tree) => describePatch(input, patchSchema.parse(patch));

  it('describes a replace as before and after', () => {
    expect(lines([{ op: 'replace', path: `${BUTTON}/props/variant`, value: 'secondary' }])).toEqual([
      {
        operation: 'replace',
        path: `${BUTTON}/props/variant`,
        before: '"primary"',
        after: '"secondary"',
        text: 'Change Stack › Button › props.variant: "primary" → "secondary"',
      },
    ]);
  });

  it('describes an add of a node, a prop, and a remove of a node and a prop', () => {
    const result = lines([
      { op: 'add', path: `${BUTTON}/props/disabled`, value: true },
      { op: 'add', path: '/children/0/children/2', value: { component: 'Input', props: { type: 'tel' } } },
      { op: 'remove', path: '/children/0/children/0' },
    ]);
    expect(result?.map((line) => line.text)).toEqual([
      'Set Stack › Button › props.disabled: true',
      'Add Input to Centered › Stack',
      'Remove Heading "Sign in" from Centered › Stack',
    ]);
  });

  it('shows a text change', () => {
    expect(lines([{ op: 'replace', path: `${BUTTON}/children/0`, value: 'Next' }])?.[0]?.text).toBe(
      'Change Stack › Button: "Continue" → "Next"',
    );
  });

  it('returns nothing for a patch that cannot be applied', () => {
    expect(lines([{ op: 'remove', path: '/children/9' }])).toBeUndefined();
  });
});

describe('outlineOf', () => {
  it('lists every component node with its path, depth and name text', () => {
    expect(outlineOf(tree).map((item) => [item.path, item.depth, item.component, item.text])).toEqual([
      ['', 0, 'Centered', undefined],
      ['/children/0', 1, 'Stack', undefined],
      ['/children/0/children/0', 2, 'Heading', 'Sign in'],
      ['/children/0/children/1', 2, 'FormField', 'Email'],
      ['/children/0/children/1/children/0', 3, 'Input', undefined],
      ['/children/0/children/2', 2, 'Button', 'Continue'],
    ]);
  });

  it('includes nodes in slots, with escaped names, and skips texts and bad values', () => {
    const outline = outlineOf({
      component: 'Panel',
      props: { title: 'Billing' },
      slots: { 'a/b': [{ component: 'Button', children: ['Save'] }, 'text'] },
      children: ['hello', 5, null],
    });
    expect(outline.map((item) => [item.path, item.text])).toEqual([
      ['', 'hello'],
      ['/slots/a~1b/0', 'Save'],
    ]);
    expect(outlineOf('text')).toEqual([]);
    expect(outlineOf(undefined)).toEqual([]);
  });

  it('gives paths that valueAtPointer reads back as the same nodes', () => {
    for (const item of outlineOf(tree)) {
      expect((valueAtPointer(tree, item.path) as { component: string }).component).toBe(item.component);
    }
  });
});
