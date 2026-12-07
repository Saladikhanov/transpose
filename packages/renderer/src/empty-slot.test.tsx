import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TreeRenderer } from './TreeRenderer.tsx';

const dialog = (slots: unknown) => ({
  component: 'Dialog',
  props: { title: 'Delete file', open: true },
  slots,
  children: [{ component: 'Text', children: ['This file will be removed.'] }],
});

describe('an empty slot', () => {
  it('is the same as a slot that is not given, so a Dialog with `trigger: []` still renders', () => {
    const empty = renderToStaticMarkup(<TreeRenderer tree={dialog({ trigger: [] })} />);
    expect(empty).not.toContain('Cannot render');
    expect(empty).toBe(renderToStaticMarkup(<TreeRenderer tree={dialog({})} />));
  });
});
