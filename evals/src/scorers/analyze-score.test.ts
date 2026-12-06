import type { SemanticTree } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { labelSchema, loadDataset, type Label } from '../dataset.ts';
import { normalizeText, scoreAnalyze } from './analyze-score.ts';

type Spec = readonly [kind: string, text: string];
type RegionSpec = readonly [role: string, elements: readonly Spec[]];

function labelOf(regions: readonly RegionSpec[]): Label {
  return labelSchema.parse({
    id: 'x',
    title: 'T',
    summary: 'S',
    viewport: { width: 1, height: 1 },
    sourceHash: 'a'.repeat(64),
    regions: regions.map(([role, elements]) => ({
      role,
      label: '',
      elements: elements.map(([kind, text]) => ({ kind, text })),
    })),
  });
}

function treeOf(regions: readonly RegionSpec[]): SemanticTree {
  let next = 0;
  return {
    screen: { title: 'T', summary: 'S' },
    regions: regions.map(([role, elements], index) => ({
      id: `r${String(index + 1)}`,
      role: role as SemanticTree['regions'][number]['role'],
      label: '',
      elements: elements.map(([kind, text]) => ({
        id: `e${String((next += 1))}`,
        kind: kind as SemanticTree['regions'][number]['elements'][number]['kind'],
        text,
      })),
    })),
  };
}

describe('normalizeText', () => {
  it('ignores case and spacing', () => {
    expect(normalizeText('  Sign   IN\n')).toBe('sign in');
  });

  it('treats apostrophes, quotes, dashes and the ellipsis as the same', () => {
    expect(normalizeText('Передано кур\u2019єру')).toBe(normalizeText("Передано кур'єру"));
    expect(normalizeText('Передано кур\u02bcєру')).toBe(normalizeText("Передано кур'єру"));
    expect(normalizeText('\u201cHi\u201d \u2013 wait\u2026')).toBe('"hi" - wait...');
  });

  it('treats composed and decomposed letters as the same', () => {
    expect(normalizeText('Café')).toBe(normalizeText('Café'));
  });
});

describe('scoreAnalyze', () => {
  const form: RegionSpec = [
    'form',
    [
      ['heading', 'Sign in'],
      ['button', 'Go'],
    ],
  ];

  it('scores 1 and 1 for the same elements', () => {
    const score = scoreAnalyze(labelOf([form]), treeOf([form]));
    expect(score).toMatchObject({
      expected: 2,
      found: 2,
      matched: 2,
      recall: 1,
      precision: 1,
      missed: [],
      extra: [],
    });
  });

  it('matches text without case and spacing', () => {
    const score = scoreAnalyze(
      labelOf([form]),
      treeOf([
        [
          'form',
          [
            ['heading', 'SIGN  in'],
            ['button', 'go'],
          ],
        ],
      ]),
    );
    expect(score.matched).toBe(2);
  });

  it('lowers recall when an element is missing', () => {
    const score = scoreAnalyze(labelOf([form]), treeOf([['form', [['heading', 'Sign in']]]]));
    expect(score).toMatchObject({ recall: 0.5, precision: 1 });
    expect(score.missed).toEqual([{ kind: 'button', text: 'Go', regionRole: 'form' }]);
  });

  it('lowers precision for an element that is not in the label', () => {
    const score = scoreAnalyze(
      labelOf([form]),
      treeOf([
        [
          'form',
          [
            ['heading', 'Sign in'],
            ['button', 'Go'],
            ['text', 'Extra'],
          ],
        ],
      ]),
    );
    expect(score).toMatchObject({ recall: 1 });
    expect(score.precision).toBeCloseTo(2 / 3);
    expect(score.extra).toEqual([{ kind: 'text', text: 'Extra', regionRole: 'form' }]);
  });

  it('needs the same kind', () => {
    const score = scoreAnalyze(
      labelOf([form]),
      treeOf([
        [
          'form',
          [
            ['text', 'Sign in'],
            ['button', 'Go'],
          ],
        ],
      ]),
    );
    expect(score).toMatchObject({ matched: 1, recall: 0.5, precision: 0.5 });
  });

  it('does not need the same region role for an element with text', () => {
    const score = scoreAnalyze(
      labelOf([form]),
      treeOf([
        [
          'content',
          [
            ['heading', 'Sign in'],
            ['button', 'Go'],
          ],
        ],
      ]),
    );
    expect(score.matched).toBe(2);
  });

  it('uses a found element only once', () => {
    const two: RegionSpec = [
      'actions',
      [
        ['button', 'Save'],
        ['button', 'Save'],
      ],
    ];
    const score = scoreAnalyze(labelOf([two]), treeOf([['actions', [['button', 'Save']]]]));
    expect(score).toMatchObject({ expected: 2, found: 1, matched: 1, recall: 0.5, precision: 1 });
  });

  describe('elements with no text', () => {
    const picture: RegionSpec = [
      'content',
      [
        ['image', ''],
        ['image', ''],
        ['heading', 'Title'],
      ],
    ];

    it('matches the same kind with no text in a region of the same role, in order', () => {
      const score = scoreAnalyze(
        labelOf([picture]),
        treeOf([
          [
            'content',
            [
              ['image', ''],
              ['image', ''],
              ['heading', 'Title'],
            ],
          ],
        ]),
      );
      expect(score).toMatchObject({ matched: 3, recall: 1, precision: 1 });
    });

    it('counts a missing second picture', () => {
      const score = scoreAnalyze(
        labelOf([picture]),
        treeOf([
          [
            'content',
            [
              ['image', ''],
              ['heading', 'Title'],
            ],
          ],
        ]),
      );
      expect(score).toMatchObject({ matched: 2, recall: 2 / 3, precision: 1 });
    });

    it('does not match a region with another role', () => {
      const score = scoreAnalyze(
        labelOf([picture]),
        treeOf([
          [
            'header',
            [
              ['image', ''],
              ['image', ''],
              ['heading', 'Title'],
            ],
          ],
        ]),
      );
      expect(score.matched).toBe(1);
    });

    it('does not match a found element that has text', () => {
      const score = scoreAnalyze(
        labelOf([['content', [['icon', '']]]]),
        treeOf([['content', [['icon', 'Search']]]]),
      );
      expect(score).toMatchObject({ matched: 0, recall: 0, precision: 0 });
    });
  });

  it('scores 0 and 0 when nothing was found', () => {
    const score = scoreAnalyze(labelOf([form]), treeOf([['form', []]]));
    expect(score).toMatchObject({ found: 0, matched: 0, recall: 0, precision: 0 });
  });
});

describe('scoreAnalyze on the dataset', () => {
  it.each(loadDataset().map((entry) => [entry.label.id, entry.label] as const))(
    'scores 1 and 1 when %s is read back from its own label',
    (_id, label) => {
      const tree = treeOf(
        label.regions.map(
          (region) => [region.role, region.elements.map((e) => [e.kind, e.text] as const)] as const,
        ),
      );
      expect(scoreAnalyze(label, tree)).toMatchObject({ recall: 1, precision: 1 });
    },
  );
});
