import { describe, expect, it } from 'vitest';
import { describePatch } from './patch-describe.ts';
import { BUTTON, tree } from './patch-fixtures.ts';
import { patchSchema } from './patch.ts';

describe('describePatch', () => {
  const lines = (patch: unknown, input: unknown = tree) => describePatch(input, patchSchema.parse(patch));

  it('describes a replace as before and after', () => {
    expect(lines([{ op: 'replace', path: `${BUTTON}/props/variant`, value: 'secondary' }])).toEqual([
      {
        operation: 'replace',
        path: `${BUTTON}/props/variant`,
        before: '"primary"',
        after: '"secondary"',
        text: 'Change Stack › Button › props.variant: "primary" → "secondary"',
      },
    ]);
  });

  it('describes an add of a node, a prop, and a remove of a node and a prop', () => {
    const result = lines([
      { op: 'add', path: `${BUTTON}/props/disabled`, value: true },
      { op: 'add', path: '/children/0/children/2', value: { component: 'Input', props: { type: 'tel' } } },
      { op: 'remove', path: '/children/0/children/0' },
    ]);
    expect(result?.map((line) => line.text)).toEqual([
      'Set Stack › Button › props.disabled: true',
      'Add Input to Centered › Stack, at position 3',
      'Remove Heading "Sign in" from Centered › Stack',
    ]);
  });

  it('shows the value that an add overwrites, and says where an add at the end goes', () => {
    const result = lines([
      { op: 'add', path: `${BUTTON}/props/variant`, value: 'ghost' },
      { op: 'add', path: '/children/0/children/-', value: { component: 'Text', children: ['End'] } },
    ]);
    expect(result?.[0]).toMatchObject({
      before: '"primary"',
      after: '"ghost"',
      text: 'Change Stack › Button › props.variant: "primary" → "ghost"',
    });
    expect(result?.[1]?.text).toBe('Add Text "End" to Centered › Stack, at the end');
  });

  it('shows a text change', () => {
    expect(lines([{ op: 'replace', path: `${BUTTON}/children/0`, value: 'Next' }])?.[0]?.text).toBe(
      'Change Stack › Button: "Continue" → "Next"',
    );
  });

  it('returns nothing for a patch that cannot be applied', () => {
    expect(lines([{ op: 'remove', path: '/children/9' }])).toBeUndefined();
  });
});
