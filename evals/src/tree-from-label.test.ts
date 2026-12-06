import { describe, expect, it } from 'vitest';
import { loadDataset } from './dataset.ts';
import { scoreAnalyze } from './scorers/analyze-score.ts';
import { treeFromLabel } from './tree-from-label.ts';

describe('treeFromLabel', () => {
  it.each(loadDataset().map((entry) => [entry.label.id, entry.label] as const))(
    'makes a valid semantic tree that matches the label of %s',
    (_id, label) => {
      const tree = treeFromLabel(label);
      expect(tree.regions).toHaveLength(label.regions.length);
      expect(scoreAnalyze(label, tree)).toMatchObject({ recall: 1, precision: 1 });
    },
  );

  it('gives each region and element a unique id', () => {
    const label = loadDataset()[0]?.label;
    if (label === undefined) throw new Error('The dataset is empty.');
    const tree = treeFromLabel(label);
    const ids = tree.regions.flatMap((region) => [
      region.id,
      ...region.elements.map((element) => element.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
