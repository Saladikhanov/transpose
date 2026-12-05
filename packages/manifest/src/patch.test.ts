import { describe, expect, it } from 'vitest';
import { BUTTON, FIELD, tree } from './patch-fixtures.ts';
import {
  applyPatch,
  parsePatch,
  parsePointer,
  patchSchema,
  patchScopeErrors,
  valueAtPointer,
} from './patch.ts';
import { loadManifest } from './test-manifest.ts';
import { validateTree } from './validate.ts';

const manifest = loadManifest();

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

describe('patchScopeErrors, with operations that move the selected element', () => {
  const patch = (...operations: object[]) => patchSchema.parse(operations);
  const node = { component: 'Text', children: ['x'] };

  it('refuses a change to the selected path after the selected element was removed', () => {
    const errors = patchScopeErrors(
      patch({ op: 'remove', path: FIELD }, { op: 'replace', path: FIELD, value: node }),
      FIELD,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Operation 2');
    expect(errors[0]).toContain('The selected element was removed.');
  });

  it('allows an add in the list after the selected element was removed', () => {
    expect(
      patchScopeErrors(patch({ op: 'remove', path: FIELD }, { op: 'add', path: FIELD, value: node }), FIELD),
    ).toEqual([]);
  });

  it('refuses a remove of the old index after an add above the selected element moved it', () => {
    const errors = patchScopeErrors(
      patch({ op: 'add', path: '/children/0/children/0', value: node }, { op: 'remove', path: FIELD }),
      FIELD,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('now at /children/0/children/2');
  });

  it('allows the new index after an add above the selected element, and after an add at its own index', () => {
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: FIELD, value: node },
          { op: 'replace', path: '/children/0/children/2/props/label', value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: '/children/0/children/0', value: node },
          { op: 'replace', path: '/children/0/children/2/props/label', value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
  });

  it('does not move the selected element for an add after it or at the end', () => {
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: '/children/0/children/-', value: node },
          { op: 'add', path: '/children/0/children/2', value: node },
          { op: 'replace', path: `${FIELD}/props/label`, value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
  });

  it('does not mix /children/1 with /children/10, and refuses a leading zero', () => {
    expect(
      patchScopeErrors(patch({ op: 'replace', path: '/children/10/props/x', value: 1 }), '/children/1'),
    ).toHaveLength(1);
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/01', value: node }), '/children/1'),
    ).toHaveLength(1);
  });

  it('allows a sibling add in a slot, and refuses a remove with - at the end', () => {
    const slot = '/slots/actions/0';
    expect(patchScopeErrors(patch({ op: 'add', path: '/slots/actions/-', value: node }), slot)).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: '/slots/actions/-' }), slot)).toHaveLength(1);
    expect(
      patchScopeErrors(patch({ op: 'replace', path: '/slots/actions/-', value: node }), slot),
    ).toHaveLength(1);
  });

  it('refuses a selected path that is not an element of a list', () => {
    expect(patchScopeErrors(patch({ op: 'remove', path: '/a/b' }), '/a/props')).toHaveLength(1);
    expect(patchScopeErrors(patch({ op: 'remove', path: '/a/b' }), 'a/0')).toHaveLength(1);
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

describe('applyPatch, more cases', () => {
  it('overwrites a key with add, and refuses - and a missing index for replace and remove', () => {
    const result = apply([{ op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' }]);
    expect(valueAtPointer(result.ok ? result.tree : undefined, `${BUTTON}/props/variant`)).toBe('ghost');
    expect(apply([{ op: 'replace', path: '/children/0/children/-', value: 1 }]).ok).toBe(false);
    expect(apply([{ op: 'remove', path: '/children/0/children/-' }]).ok).toBe(false);
  });

  it('refuses __proto__ as the last key, and leaves every prototype as it was', () => {
    const result = apply([{ op: 'add', path: `${BUTTON}/props/__proto__`, value: { polluted: true } }]);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain('not allowed');
    expect(Object.getPrototypeOf(valueAtPointer(tree, `${BUTTON}/props`))).toBe(Object.prototype);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('works with an empty-string key and with a number-like key on an object', () => {
    const input = { a: { '': 1, '0': 2 } };
    const result = applyPatch(
      input,
      patchSchema.parse([
        { op: 'replace', path: '/a/', value: 3 },
        { op: 'replace', path: '/a/0', value: 4 },
      ]),
    );
    expect(result.ok ? result.tree : undefined).toEqual({ a: { '': 3, '0': 4 } });
  });
});

describe('parsePatch', () => {
  it('returns the patch for a valid value', () => {
    const result = parsePatch([{ op: 'remove', path: '/a' }]);
    expect(result).toEqual({ ok: true, patch: [{ op: 'remove', path: '/a' }] });
  });

  it('returns an error with the place of each problem', () => {
    const result = parsePatch([{ op: 'move', path: '/a' }]);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain('0');
  });

  it('does not throw for a value that is too long, or nested too deep', () => {
    const long = parsePatch([{ op: 'add', path: '/a', value: 'x'.repeat(30_000) }]);
    expect(long.ok ? '' : long.error).toContain('longer than 20000');
    let deep: unknown = 'x';
    for (let level = 0; level < 20_000; level += 1) deep = [deep];
    const nested = parsePatch([{ op: 'add', path: '/a', value: deep }]);
    expect(nested.ok).toBe(false);
  });
});
