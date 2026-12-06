import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadDataset } from './dataset.ts';
import { checkResults } from './gate.ts';
import { currentManifestHash, currentPrompts, labelHashOf } from './inputs.ts';
import { readHumanScores } from './judge-agreement.ts';
import { renderReport, REPORT_PATH } from './report.ts';
import { latestResultsPath, readResults } from './results.ts';
import { readThresholds } from './thresholds.ts';

describe('the committed results', () => {
  const path = latestResultsPath();

  it('exist', () => {
    expect(path, 'There is no results file. Run: pnpm --filter @transpose/evals eval').toBeDefined();
  });

  it('pass the gate: the floor, the prompt versions and the screens of the dataset', () => {
    if (path === undefined) return;
    const problems = checkResults({
      results: readResults(path),
      thresholds: readThresholds(),
      prompts: currentPrompts(),
      manifestHash: currentManifestHash(),
      dataset: loadDataset().map((entry) => ({
        id: entry.label.id,
        sourceHash: entry.label.sourceHash,
        labelHash: labelHashOf(entry.label),
      })),
    });
    expect(problems).toEqual([]);
  });

  it('are the source of docs/evals.md', () => {
    if (path === undefined) return;
    const expected = renderReport(readResults(path), readThresholds(), readHumanScores());
    expect(readFileSync(REPORT_PATH, 'utf8'), 'Run: pnpm --filter @transpose/evals eval:report').toBe(
      expected,
    );
  });
});
