import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TreeRenderer } from './TreeRenderer.tsx';

const tree = {
  component: 'Stack',
  props: { gap: '4' },
  children: [
    { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
    { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
  ],
};

const html = (value: unknown, selectable: boolean) =>
  renderToStaticMarkup(<TreeRenderer tree={value} selectable={selectable} />);

const WRAPPER = /^<span data-node-path="[^"]*" style="display:contents">$/;

/** Removes the marker spans and only them: each marker open tag with the close tag that matches it by nesting. */
function withoutWrappers(markup: string): string {
  const tokens = markup.split(/(<span[^>]*>|<\/span>)/);
  const stack: boolean[] = [];
  return tokens
    .filter((token) => {
      if (token.startsWith('</span')) return !(stack.pop() ?? false);
      if (token.startsWith('<span')) {
        const marker = WRAPPER.test(token);
        stack.push(marker);
        return !marker;
      }
      return true;
    })
    .join('');
}

describe('TreeRenderer selectable mode', () => {
  it('marks every component node with its path, and no text', () => {
    const markup = html(tree, true);
    const paths = [...markup.matchAll(/data-node-path="([^"]*)"/g)].map((match) => match[1]);
    expect(paths).toEqual(['', 'children[0]', 'children[1]']);
    expect(markup).not.toContain('data-node-path="children[0].children[0]"');
  });

  it('has no mark when it is off, which is the default', () => {
    expect(html(tree, false)).not.toContain('data-node-path');
    expect(renderToStaticMarkup(<TreeRenderer tree={tree} />)).toBe(html(tree, false));
  });

  it('changes nothing else: the markup without the wrappers is the markup without the mode', () => {
    expect(withoutWrappers(html(tree, true))).toBe(html(tree, false));
  });

  it('closes each wrapper right after the node it marks', () => {
    const markup = html(tree, true);
    expect(markup.match(/<span data-node-path=/g)).toHaveLength(3);
    expect(markup.match(/<\/span>/g)).toHaveLength(3);
    expect(markup).toContain('<span data-node-path="children[1]" style="display:contents"><button');
    expect(markup).toMatch(/<\/button><\/span><\/div><\/span>$/);
  });

  it('marks the placeholders of a bad node and of an unknown component', () => {
    const bad = {
      component: 'Stack',
      children: [
        { component: 'Button', props: { variant: 'huge' }, children: ['Go'] },
        { component: 'Nope' },
      ],
    };
    const paths = [...html(bad, true).matchAll(/data-node-path="([^"]*)"/g)].map((match) => match[1]);
    expect(paths).toEqual(['', 'children[0]', 'children[1]']);
  });

  it('does not wrap a one-node slot, so the parent can pass props to it', () => {
    const withSlot = {
      component: 'Panel',
      props: { title: 'Billing' },
      slots: { actions: [{ component: 'Button', children: ['Save'] }] },
      children: ['Text'],
    };
    const paths = [...html(withSlot, true).matchAll(/data-node-path="([^"]*)"/g)].map((match) => match[1]);
    expect(paths).toEqual(['']);
  });
});
