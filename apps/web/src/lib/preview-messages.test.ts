import { describe, expect, it } from 'vitest';
import {
  isReadyMessage,
  parseOutlineMessage,
  parseSelectMessage,
  PREVIEW_OUTLINE,
  parseTreeMessage,
  PREVIEW_SELECT,
  PREVIEW_READY,
  PREVIEW_TREE,
  scaleToFit,
} from './preview-messages.ts';

describe('preview messages', () => {
  it('reads a tree message, and refuses one with no tree', () => {
    expect(parseTreeMessage({ type: PREVIEW_TREE, tree: { component: 'Panel' } })).toEqual({
      tree: { component: 'Panel' },
      selectable: false,
      selected: undefined,
    });
    expect(parseTreeMessage({ type: PREVIEW_TREE })).toBeUndefined();
  });

  it('ignores a message that is not for the frame', () => {
    expect(parseTreeMessage({ type: 'other', tree: {} })).toBeUndefined();
    expect(parseTreeMessage('text')).toBeUndefined();
    expect(parseTreeMessage(null)).toBeUndefined();
  });

  it('knows the ready message', () => {
    expect(isReadyMessage({ type: PREVIEW_READY })).toBe(true);
    expect(isReadyMessage({ type: PREVIEW_TREE })).toBe(false);
    expect(isReadyMessage(null)).toBe(false);
  });
});

describe('selection messages', () => {
  it('reads selectable and selected from a tree message', () => {
    expect(
      parseTreeMessage({ type: PREVIEW_TREE, tree: {}, selectable: true, selected: 'children[1]' }),
    ).toEqual({
      tree: {},
      selectable: true,
      selected: 'children[1]',
    });
    expect(
      parseTreeMessage({ type: PREVIEW_TREE, tree: {}, selectable: true, selected: null })?.selected,
    ).toBeUndefined();
    expect(parseTreeMessage({ type: PREVIEW_TREE, tree: {}, selectable: 'yes' })).toBeUndefined();
  });

  it('reads the node path that the frame sends, also the root, and refuses anything else', () => {
    expect(parseSelectMessage({ type: PREVIEW_SELECT, path: 'children[0]' })).toEqual({
      path: 'children[0]',
    });
    expect(parseSelectMessage({ type: PREVIEW_SELECT, path: '' })).toEqual({ path: '' });
    expect(parseSelectMessage({ type: PREVIEW_SELECT })).toBeUndefined();
    expect(parseSelectMessage({ type: PREVIEW_SELECT, path: 'x'.repeat(501) })).toBeUndefined();
    expect(parseSelectMessage({ type: PREVIEW_TREE, path: 'a' })).toBeUndefined();
  });
});

describe('outline message', () => {
  it('reads whether the outline was drawn, and refuses anything else', () => {
    expect(parseOutlineMessage({ type: PREVIEW_OUTLINE, visible: false })).toEqual({ visible: false });
    expect(parseOutlineMessage({ type: PREVIEW_OUTLINE, visible: 'no' })).toBeUndefined();
    expect(parseOutlineMessage({ type: PREVIEW_SELECT, visible: true })).toBeUndefined();
  });
});

describe('scaleToFit', () => {
  it('scales a wide frame down to its column, and never scales up', () => {
    expect(scaleToFit(1280, 640)).toBe(0.5);
    expect(scaleToFit(390, 640)).toBe(1);
    expect(scaleToFit(768, 768)).toBe(1);
  });

  it('keeps scale 1 before the column is measured', () => {
    expect(scaleToFit(1280, 0)).toBe(1);
  });
});
