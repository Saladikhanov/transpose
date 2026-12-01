import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixture-list.ts';
import { printNode, printProp, printText } from './print.ts';
import { treeToTsx } from './tree-to-tsx.ts';

describe('treeToTsx', () => {
  it.each(FIXTURES)(
    'matches the committed $file (run `pnpm --filter @transpose/codegen fixtures` after a change)',
    async ({ componentName, tree, file }) => {
      const expected = readFileSync(new URL(`fixtures/${file}`, import.meta.url), 'utf8');
      expect(await treeToTsx(tree, { componentName })).toBe(expected);
    },
  );

  it('gives the same text for the same tree twice', async () => {
    const [first] = FIXTURES;
    if (first === undefined) throw new Error('No fixtures.');
    expect(await treeToTsx(first.tree, first)).toBe(await treeToTsx(first.tree, first));
  });

  it('does not depend on the order of prop keys', async () => {
    const a = { component: 'Button', props: { variant: 'primary', width: 'full' }, children: ['Go'] };
    const b = { component: 'Button', props: { width: 'full', variant: 'primary' }, children: ['Go'] };
    expect(await treeToTsx(a, { componentName: 'A' })).toBe(await treeToTsx(b, { componentName: 'A' }));
  });

  it('rejects an invalid tree with the errors', async () => {
    await expect(treeToTsx({ component: 'Card' }, { componentName: 'Screen' })).rejects.toThrow(
      'component: Unknown component "Card".',
    );
  });

  it('rejects a name that is not PascalCase', async () => {
    await expect(treeToTsx('text', { componentName: 'sign-in' })).rejects.toThrow('PascalCase');
  });
});

describe('print', () => {
  it('escapes JSX special characters in text', () => {
    expect(printText('Price {total} <b>')).toBe('{"Price {total} <b>"}');
    expect(printText(' padded')).toBe('{" padded"}');
    expect(printText('Plain text')).toBe('Plain text');
  });

  it('prints each prop kind', () => {
    expect(printProp('disabled', true)).toBe('disabled');
    expect(printProp('disabled', false)).toBe('disabled={false}');
    expect(printProp('level', 2)).toBe('level={2}');
    expect(printProp('title', 'Say "hi"')).toBe('title={"Say \\"hi\\""}');
  });

  it('prints a component with no children as self-closing', () => {
    expect(printNode({ component: 'Input', props: { type: 'email' } })).toBe('<Input type="email" />');
  });
});
