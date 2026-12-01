import { describe, expect, it } from 'vitest';
import { billingTree, signInTree } from './fixtures/index.ts';
import { createTreeSchema } from './schema.ts';
import { loadManifest } from './test-manifest.ts';
import { validateTree } from './validate.ts';

const manifest = loadManifest();
const schema = createTreeSchema(manifest);

const invalid: readonly [string, unknown, string, string][] = [
  ['an unknown component', { component: 'Card' }, 'component', 'Unknown component "Card".'],
  [
    'a wrong enum value',
    { component: 'Button', props: { variant: 'danger' }, children: ['Go'] },
    'props.variant',
    'Invalid option',
  ],
  ['a missing required prop', { component: 'Heading', children: ['Hi'] }, 'props.level', 'Invalid'],
  [
    'className',
    { component: 'Button', props: { className: 'p-4' }, children: ['Go'] },
    'props.className',
    'Unknown prop',
  ],
  ['style at node level', { component: 'Text', style: {}, children: ['Hi'] }, 'style', 'Unknown key "style"'],
  [
    'a function value',
    { component: 'Button', props: { onClick: () => undefined }, children: ['Go'] },
    'props.onClick',
    'Unknown prop',
  ],
  [
    'children on a component that takes none',
    { component: 'Input', children: ['x'] },
    'children',
    'takes no children',
  ],
  ['missing required children', { component: 'Button' }, 'children', 'needs children'],
  [
    'an unknown slot',
    { component: 'Panel', slots: { footer: [] }, children: ['x'] },
    'slots.footer',
    'Unknown slot',
  ],
];

describe('validateTree', () => {
  it.each([
    ['sign-in', signInTree],
    ['billing', billingTree],
  ])('accepts the %s fixture', (_name, tree) => {
    expect(validateTree(tree, manifest)).toEqual({ ok: true, tree });
  });

  it.each(invalid)('rejects %s with a path', (_name, tree, path, message) => {
    const result = validateTree(tree, manifest);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors).toContainEqual({ path, message: expect.stringContaining(message) as string });
  });

  it('reports the path of a nested error', () => {
    const tree = {
      component: 'Stack',
      children: ['ok', { component: 'Badge', props: { tone: 'pink' }, children: ['x'] }],
    };
    const result = validateTree(tree, manifest);
    expect(!result.ok && result.errors[0]?.path).toBe('children[1].props.tone');
  });
});

describe('createTreeSchema', () => {
  it('agrees with validateTree on every fixture', () => {
    expect(schema.safeParse(signInTree).success).toBe(true);
    expect(schema.safeParse(billingTree).success).toBe(true);
    for (const [, tree] of invalid) expect(schema.safeParse(tree).success).toBe(false);
  });
});
