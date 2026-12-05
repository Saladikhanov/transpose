import { describe, expect, it } from 'vitest';
import { countPlaceholders } from './placeholder-count.ts';

const text = (value: string) => ({ component: 'Text', children: [value] });

describe('countPlaceholders', () => {
  it('is 0 for a valid tree', () => {
    expect(countPlaceholders({ component: 'Stack', children: [text('Hi')] })).toBe(0);
  });

  it('counts a node with two wrong props once', () => {
    const tree = {
      component: 'Stack',
      children: [{ component: 'Text', props: { tone: 'x', size: 'y' }, children: ['Hi'] }],
    };
    expect(countPlaceholders(tree)).toBe(1);
  });

  it('counts two separate wrong nodes twice', () => {
    const wrong = { component: 'Text', props: { tone: 'x' }, children: ['Hi'] };
    expect(countPlaceholders({ component: 'Stack', children: [wrong, text('ok'), wrong] })).toBe(2);
  });

  it('does not count an error inside a node that already shows a placeholder', () => {
    const inner = { component: 'Text', props: { tone: 'x' }, children: ['Hi'] };
    const tree = { component: 'Stack', children: [{ component: 'Nope', children: [inner] }] };
    expect(countPlaceholders(tree)).toBe(1);
  });

  it('counts a wrong root as one placeholder', () => {
    expect(countPlaceholders({ component: 'Nope' })).toBe(1);
  });
});
