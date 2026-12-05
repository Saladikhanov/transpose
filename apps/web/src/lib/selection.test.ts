import { describe, expect, it } from 'vitest';
import { describeSelection, outlineRows } from './selection.ts';

const tree = {
  component: 'Centered',
  children: [
    {
      component: 'Stack',
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
        { component: 'FormField', props: { label: 'Email' }, children: [{ component: 'Input' }] },
        { component: 'Button', children: ['Continue'] },
      ],
    },
  ],
};

describe('outlineRows', () => {
  it('names each node, and the components above it with the nearest first', () => {
    expect(outlineRows(tree).map((row) => [row.pointer, row.name, row.ancestors])).toEqual([
      ['', 'Centered', ''],
      ['/children/0', 'Stack', 'Centered'],
      ['/children/0/children/0', 'Heading “Sign in”', 'Stack, Centered'],
      ['/children/0/children/1', 'FormField “Email”', 'Stack, Centered'],
      ['/children/0/children/1/children/0', 'Input', 'FormField, Stack, Centered'],
      ['/children/0/children/2', 'Button “Continue”', 'Stack, Centered'],
    ]);
  });

  it('is empty for something that is not a tree', () => {
    expect(outlineRows(undefined)).toEqual([]);
    expect(outlineRows('x')).toEqual([]);
  });
});

describe('describeSelection', () => {
  it('gives the component and its text', () => {
    expect(describeSelection(tree, '/children/0/children/2')).toBe('Button “Continue”');
    expect(describeSelection(tree, '/children/0/children/1/children/0')).toBe('Input');
    expect(describeSelection(tree, '')).toBe('Centered');
  });

  it('returns undefined for a pointer that is not a component node', () => {
    expect(describeSelection(tree, '/children/9')).toBeUndefined();
    expect(describeSelection(tree, '/children/0/children/0/children/0')).toBeUndefined();
    expect(describeSelection(tree, '/children')).toBeUndefined();
  });
});
