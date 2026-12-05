import { describe, expect, it } from 'vitest';
import { outlineOf } from './outline.ts';
import { tree } from './patch-fixtures.ts';
import { valueAtPointer } from './patch.ts';

describe('outlineOf', () => {
  it('lists every component node with its path, depth and name text', () => {
    expect(outlineOf(tree).map((item) => [item.path, item.depth, item.component, item.text])).toEqual([
      ['', 0, 'Centered', undefined],
      ['/children/0', 1, 'Stack', undefined],
      ['/children/0/children/0', 2, 'Heading', 'Sign in'],
      ['/children/0/children/1', 2, 'FormField', 'Email'],
      ['/children/0/children/1/children/0', 3, 'Input', undefined],
      ['/children/0/children/2', 2, 'Button', 'Continue'],
    ]);
  });

  it('includes nodes in slots, with escaped names, and skips texts and bad values', () => {
    const outline = outlineOf({
      component: 'Panel',
      props: { title: 'Billing' },
      slots: { 'a/b': [{ component: 'Button', children: ['Save'] }, 'text'] },
      children: ['hello', 5, null],
    });
    expect(outline.map((item) => [item.path, item.text])).toEqual([
      ['', 'hello'],
      ['/slots/a~1b/0', 'Save'],
    ]);
    expect(outlineOf('text')).toEqual([]);
    expect(outlineOf(undefined)).toEqual([]);
  });

  it('gives paths that valueAtPointer reads back as the same nodes', () => {
    for (const item of outlineOf(tree)) {
      expect((valueAtPointer(tree, item.path) as { component: string }).component).toBe(item.component);
    }
  });
});
