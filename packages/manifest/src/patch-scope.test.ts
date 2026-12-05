import { describe, expect, it } from 'vitest';
import { BUTTON, FIELD } from './patch-fixtures.ts';
import { patchSchema, patchScopeErrors } from './patch.ts';

describe('patchScopeErrors, with operations that move the selected element', () => {
  const patch = (...operations: object[]) => patchSchema.parse(operations);
  const node = { component: 'Text', children: ['x'] };

  it('refuses a change to the selected path after the selected element was removed', () => {
    const errors = patchScopeErrors(
      patch({ op: 'remove', path: FIELD }, { op: 'replace', path: FIELD, value: node }),
      FIELD,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Operation 2');
    expect(errors[0]).toContain('The selected element was removed.');
  });

  it('allows an add in the list after the selected element was removed', () => {
    expect(
      patchScopeErrors(patch({ op: 'remove', path: FIELD }, { op: 'add', path: FIELD, value: node }), FIELD),
    ).toEqual([]);
  });

  it('refuses a remove of the old index after an add above the selected element moved it', () => {
    const errors = patchScopeErrors(
      patch({ op: 'add', path: '/children/0/children/0', value: node }, { op: 'remove', path: FIELD }),
      FIELD,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('now at /children/0/children/2');
  });

  it('allows the new index after an add above the selected element, and after an add at its own index', () => {
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: FIELD, value: node },
          { op: 'replace', path: '/children/0/children/2/props/label', value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: '/children/0/children/0', value: node },
          { op: 'replace', path: '/children/0/children/2/props/label', value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
  });

  it('does not move the selected element for an add after it or at the end', () => {
    expect(
      patchScopeErrors(
        patch(
          { op: 'add', path: '/children/0/children/-', value: node },
          { op: 'add', path: '/children/0/children/2', value: node },
          { op: 'replace', path: `${FIELD}/props/label`, value: 'x' },
        ),
        FIELD,
      ),
    ).toEqual([]);
  });

  it('does not mix /children/1 with /children/10, and refuses a leading zero', () => {
    expect(
      patchScopeErrors(patch({ op: 'replace', path: '/children/10/props/x', value: 1 }), '/children/1'),
    ).toHaveLength(1);
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/01', value: node }), '/children/1'),
    ).toHaveLength(1);
  });

  it('allows a sibling add in a slot, and refuses a remove with - at the end', () => {
    const slot = '/slots/actions/0';
    expect(patchScopeErrors(patch({ op: 'add', path: '/slots/actions/-', value: node }), slot)).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: '/slots/actions/-' }), slot)).toHaveLength(1);
    expect(
      patchScopeErrors(patch({ op: 'replace', path: '/slots/actions/-', value: node }), slot),
    ).toHaveLength(1);
  });

  it('refuses a selected path that is not an element of a list', () => {
    expect(patchScopeErrors(patch({ op: 'remove', path: '/a/b' }), '/a/props')).toHaveLength(1);
    expect(patchScopeErrors(patch({ op: 'remove', path: '/a/b' }), 'a/0')).toHaveLength(1);
  });
});

describe('patchScopeErrors', () => {
  const patch = (...operations: object[]) => patchSchema.parse(operations);

  it('allows the selected node, a path inside it, and the whole tree for the root', () => {
    expect(
      patchScopeErrors(patch({ op: 'replace', path: `${BUTTON}/props/variant`, value: 'ghost' }), BUTTON),
    ).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: BUTTON }), BUTTON)).toEqual([]);
    expect(
      patchScopeErrors(patch({ op: 'replace', path: BUTTON, value: { component: 'Button' } }), BUTTON),
    ).toEqual([]);
    expect(patchScopeErrors(patch({ op: 'remove', path: FIELD }), '')).toEqual([]);
  });

  it('allows an add of a new element next to the selected one, and nothing else outside', () => {
    const node = { component: 'Text' };
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/0/children/2', value: node }), FIELD),
    ).toEqual([]);
    expect(
      patchScopeErrors(patch({ op: 'add', path: '/children/0/children/-', value: node }), FIELD),
    ).toEqual([]);
  });

  it('refuses a change to another node, a remove or replace of a sibling, and an add that is deeper or higher', () => {
    const node = { component: 'Text' };
    const errors = patchScopeErrors(
      patch(
        { op: 'replace', path: `${BUTTON}/props/variant`, value: 'ghost' },
        { op: 'remove', path: BUTTON },
        { op: 'replace', path: '/children/0/children/0', value: node },
        { op: 'add', path: '/children/0/children/0/children/-', value: 'x' },
        { op: 'add', path: '/children/-', value: node },
      ),
      FIELD,
    );
    expect(errors).toHaveLength(5);
    expect(errors[0]).toMatch(/^Operation 1 .*outside the selected element/);
  });
});
