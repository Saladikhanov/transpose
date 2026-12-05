import { describe, expect, it } from 'vitest';
import { BUTTON, FIELD, tree } from './patch-fixtures.ts';
import { applyPatch, parsePatch, parsePointer, patchSchema, valueAtPointer } from './patch.ts';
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
