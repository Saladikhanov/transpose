import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { addElement, deleteElement, findElement, moveElement, updateElement } from './tree-edit.ts';

const tree: SemanticTree = {
  screen: { title: 'Sign in', summary: 'A sign-in form.' },
  regions: [
    { id: 'r1', role: 'header', label: 'Header', elements: [{ id: 'e1', kind: 'heading', text: 'Sign in' }] },
    {
      id: 'r2',
      role: 'form',
      label: 'Form',
      elements: [
        { id: 'e2', kind: 'text-input', text: '', label: 'Email' },
        { id: 'e3', kind: 'checkbox', text: 'Keep me signed in' },
        { id: 'e4', kind: 'button', text: 'Continue', emphasis: 'primary' },
      ],
    },
  ],
};

const ids = (result: SemanticTree, regionIndex: number) =>
  result.regions[regionIndex]?.elements.map((element) => element.id);

describe('updateElement', () => {
  it('changes the text and the kind, and keeps the other fields', () => {
    const result = updateElement(tree, 'e4', { kind: 'link', text: 'Next', label: '' });
    expect(findElement(result, 'e4')?.element).toEqual({
      id: 'e4',
      kind: 'link',
      text: 'Next',
      emphasis: 'primary',
    });
  });

  it('does not change the original tree', () => {
    updateElement(tree, 'e4', { kind: 'link', text: 'Next', label: '' });
    expect(findElement(tree, 'e4')?.element.kind).toBe('button');
  });
});

describe('labels', () => {
  it('sets, changes and removes the label', () => {
    const named = updateElement(tree, 'e3', {
      kind: 'checkbox',
      text: 'Keep me signed in',
      label: ' Remember me ',
    });
    expect(findElement(named, 'e3')?.element.label).toBe('Remember me');
    const cleared = updateElement(named, 'e2', { kind: 'text-input', text: '', label: '' });
    expect(findElement(cleared, 'e2')?.element).toEqual({ id: 'e2', kind: 'text-input', text: '' });
  });

  it('adds an element with a label', () => {
    const added = addElement(tree, 'r1', { kind: 'text', text: 'Hi', label: 'Greeting' });
    expect(findElement(added, 'added-1')?.element).toEqual({
      id: 'added-1',
      kind: 'text',
      text: 'Hi',
      label: 'Greeting',
    });
  });
});

describe('deleteElement', () => {
  it('removes the element and keeps an empty region', () => {
    const result = deleteElement(tree, 'e1');
    expect(ids(result, 0)).toEqual([]);
    expect(result.regions).toHaveLength(2);
  });
});

describe('addElement', () => {
  it('adds at the end of the region with a new unique id', () => {
    const once = addElement(tree, 'r1', { kind: 'text', text: 'Welcome back', label: '' });
    const twice = addElement(once, 'r1', { kind: 'text', text: 'Second', label: '' });
    expect(ids(twice, 0)).toEqual(['e1', 'added-1', 'added-2']);
    expect(semanticTreeSchema.safeParse(twice).success).toBe(true);
  });
});

describe('moveElement', () => {
  it('moves down and up inside the region', () => {
    expect(ids(moveElement(tree, 'e2', 'down'), 1)).toEqual(['e3', 'e2', 'e4']);
    expect(ids(moveElement(tree, 'e4', 'up'), 1)).toEqual(['e2', 'e4', 'e3']);
  });

  it('does nothing at the ends of the region', () => {
    expect(ids(moveElement(tree, 'e2', 'up'), 1)).toEqual(['e2', 'e3', 'e4']);
    expect(ids(moveElement(tree, 'e4', 'down'), 1)).toEqual(['e2', 'e3', 'e4']);
  });
});

describe('findElement', () => {
  it('tells the place in the region', () => {
    expect(findElement(tree, 'e2')).toMatchObject({ isFirst: true, isLast: false });
    expect(findElement(tree, 'e4')).toMatchObject({ isFirst: false, isLast: true });
    expect(findElement(tree, 'nope')).toBeUndefined();
  });
});
