import type { Manifest } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { scoreMap } from './map-score.ts';

const manifest = manifestJson as unknown as Manifest;
const validTree = {
  component: 'Stack',
  props: { gap: '4' },
  children: [
    { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
    { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
  ],
};

describe('scoreMap', () => {
  it('accepts a valid tree', () => {
    expect(scoreMap({ tree: validTree, manifest, repairs: 0, fallback: false })).toEqual({
      valid: true,
      errorCount: 0,
      errors: [],
      repairs: 0,
      fallback: false,
    });
  });

  it('counts every error of an invalid tree', () => {
    const tree = {
      ...validTree,
      children: [
        { component: 'Hero' },
        { component: 'Button', props: { variant: 'huge' }, children: ['Go'] },
      ],
    };
    const score = scoreMap({ tree, manifest, repairs: 2, fallback: true });
    expect(score.valid).toBe(false);
    expect(score.errorCount).toBe(2);
    expect(score.errors.map((error) => error.path)).toEqual([
      'children[0].component',
      'children[1].props.variant',
    ]);
    expect(score.repairs).toBe(2);
  });

  it('is not valid when Map fell back, even if the tree passes', () => {
    expect(scoreMap({ tree: validTree, manifest, repairs: 2, fallback: true })).toMatchObject({
      valid: false,
      errorCount: 0,
    });
  });

  it.each([
    ['a string', 'text'],
    ['null', null],
    ['an array', [validTree]],
  ])('is not valid for %s', (_name, tree) => {
    expect(scoreMap({ tree, manifest, repairs: 0, fallback: false })).toMatchObject({
      valid: false,
      errorCount: 1,
    });
  });
});
