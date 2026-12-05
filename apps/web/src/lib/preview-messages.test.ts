import { describe, expect, it } from 'vitest';
import { isReadyMessage, parseTreeMessage, PREVIEW_READY, PREVIEW_TREE } from './preview-messages.ts';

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
