import { describe, expect, it } from 'vitest';
import { errorsByNode, nodePathOf } from './node-path.ts';

describe('nodePathOf', () => {
  it.each([
    ['root', ''],
    ['props.level', ''],
    ['children', ''],
    ['children[1]', 'children[1]'],
    ['children[1].props.tone', 'children[1]'],
    ['slots.actions[0].children[2].component', 'slots.actions[0].children[2]'],
  ])('maps %s to %s', (errorPath, nodePath) => {
    expect(nodePathOf(errorPath)).toBe(nodePath);
  });
});

describe('errorsByNode', () => {
  it('groups messages by node', () => {
    const grouped = errorsByNode([
      { path: 'children[0].props.tone', message: 'a' },
      { path: 'children[0].component', message: 'b' },
      { path: 'props.title', message: 'c' },
    ]);
    expect(grouped.get('children[0]')).toEqual(['a', 'b']);
    expect(grouped.get('')).toEqual(['c']);
  });
});
