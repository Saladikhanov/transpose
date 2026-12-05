import { describe, expect, it } from 'vitest';
import { outlineOf } from './outline.ts';
import { nodePathToPointer, pointerToNodePath } from './node-path.ts';
import { tree } from './patch-fixtures.ts';

describe('nodePathToPointer', () => {
  it('turns the paths of the renderer into JSON Pointers', () => {
    expect(nodePathToPointer('')).toBe('');
    expect(nodePathToPointer('root')).toBe('');
    expect(nodePathToPointer('children[1]')).toBe('/children/1');
    expect(nodePathToPointer('children[0].children[2]')).toBe('/children/0/children/2');
    expect(nodePathToPointer('children[0].slots.actions[1]')).toBe('/children/0/slots/actions/1');
  });

  it('returns undefined for a path in another format', () => {
    expect(nodePathToPointer('/children/1')).toBeUndefined();
    expect(nodePathToPointer('children[x]')).toBeUndefined();
    expect(nodePathToPointer('children.[1]')).toBeUndefined();
  });
});

describe('pointerToNodePath', () => {
  it('is the reverse, for every node of the outline', () => {
    for (const item of outlineOf(tree)) {
      const nodePath = pointerToNodePath(item.path);
      expect(nodePath).toBeDefined();
      expect(nodePathToPointer(nodePath ?? '')).toBe(item.path);
    }
    expect(pointerToNodePath('/children/0/slots/actions/1')).toBe('children[0].slots.actions[1]');
  });

  it('returns undefined for a pointer that has a key the renderer paths cannot hold', () => {
    expect(pointerToNodePath('/a b/0')).toBeUndefined();
    expect(pointerToNodePath('a')).toBeUndefined();
  });
});
