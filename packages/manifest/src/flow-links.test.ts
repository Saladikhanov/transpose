import { describe, expect, it } from 'vitest';
import { clickableNodes, flowLinkSchema, linkIsValid } from './flow-links.ts';
import { applyPatch } from './patch.ts';
import { BUTTON, FIELD, tree } from './patch-fixtures.ts';

const ids = {
  fromScreenId: '3f1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a11',
  toScreenId: '9b1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a22',
};

describe('clickableNodes', () => {
  it('lists each Button with its pointer and text, and skips other components', () => {
    expect(clickableNodes(tree)).toEqual([{ path: BUTTON, component: 'Button', text: 'Continue' }]);
  });

  it('finds a Button in a slot, and gives no controls for a tree without one', () => {
    const dialog = {
      component: 'Dialog',
      slots: {
        actions: [
          { component: 'Button', children: ['Keep'] },
          { component: 'Button', children: ['Delete'] },
        ],
      },
    };
    expect(clickableNodes(dialog).map((node) => [node.path, node.text])).toEqual([
      ['/slots/actions/0', 'Keep'],
      ['/slots/actions/1', 'Delete'],
    ]);
    expect(clickableNodes({ component: 'Text', children: ['hi'] })).toEqual([]);
    expect(clickableNodes('text')).toEqual([]);
  });
});

describe('linkIsValid', () => {
  it('is true for a control that is still there', () => {
    expect(linkIsValid(tree, { pointer: BUTTON })).toBe(true);
  });

  it('is false for a pointer that does not exist, or that points at another component or at text', () => {
    expect(linkIsValid(tree, { pointer: '/children/0/children/9' })).toBe(false);
    expect(linkIsValid(tree, { pointer: FIELD })).toBe(false);
    expect(linkIsValid(tree, { pointer: '/children/0/children/0/children/0' })).toBe(false);
    expect(linkIsValid(tree, { pointer: 'not a pointer' })).toBe(false);
  });

  it('is false after the control was removed, or moved by an add before it', () => {
    const removed = applyPatch(tree, [{ op: 'remove', path: BUTTON }]);
    const moved = applyPatch(tree, [
      { op: 'add', path: '/children/0/children/0', value: { component: 'Text', children: ['New'] } },
    ]);
    if (!removed.ok || !moved.ok) throw new Error('The patch failed.');
    expect(linkIsValid(removed.tree, { pointer: BUTTON })).toBe(false);
    expect(linkIsValid(moved.tree, { pointer: BUTTON })).toBe(false);
  });
});

describe('flowLinkSchema', () => {
  it('accepts a link and refuses a missing field, an id that is not a uuid and an extra field', () => {
    expect(flowLinkSchema.safeParse({ ...ids, pointer: BUTTON }).success).toBe(true);
    expect(flowLinkSchema.safeParse({ ...ids }).success).toBe(false);
    expect(flowLinkSchema.safeParse({ ...ids, pointer: BUTTON, toScreenId: 'x' }).success).toBe(false);
    expect(flowLinkSchema.safeParse({ ...ids, pointer: BUTTON, extra: 1 }).success).toBe(false);
    expect(flowLinkSchema.safeParse({ ...ids, pointer: '' }).success).toBe(false);
    expect(flowLinkSchema.safeParse({ ...ids, pointer: `/${'a'.repeat(500)}` }).success).toBe(false);
  });
});
