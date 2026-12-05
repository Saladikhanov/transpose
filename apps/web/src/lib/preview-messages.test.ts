import { describe, expect, it } from 'vitest';
import {
  isReadyMessage,
  parseTreeMessage,
  PREVIEW_READY,
  PREVIEW_TREE,
  scaleToFit,
} from './preview-messages.ts';

describe('preview messages', () => {
  it('reads a tree message, and refuses one with no tree', () => {
    expect(parseTreeMessage({ type: PREVIEW_TREE, tree: { component: 'Panel' } })).toEqual({
      tree: { component: 'Panel' },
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
