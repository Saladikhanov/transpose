import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeOk, judgeOk, mapOk, results, screen, failedStep } from './result-fixtures.ts';
import { latestResultsPath, readResults, resultsSchema, summarize, writeResults } from './results.ts';

describe('summarize', () => {
  it('averages over screens, so each screen counts the same', () => {
    const summary = summarize(
      results([
        screen('a', { analyze: analyzeOk(1, 1), map: mapOk(true) }),
        screen('b', { analyze: analyzeOk(0.5, 0.75), map: mapOk(false, 3) }),
      ]),
    );
    expect(summary).toMatchObject({
      screens: 2,
      analyzeRecall: 0.75,
      analyzePrecision: 0.875,
      mapValidity: 0.5,
      mapMeanErrors: 1.5,
      inputTokens: 600,
      outputTokens: 60,
      judgeMean: 4,
      judgeScreens: 2,
      seriousViolations: 0,
      renderedScreens: 2,
    });
    expect(summary.costUsd).toBeCloseTo(0.06);
  });

  it('counts a step that ended with an error as 0 and not valid', () => {
    const failed = failedStep('The model is busy.');
    const summary = summarize(results([screen('a'), screen('b', { analyze: failed, map: failed })]));
    expect(summary).toMatchObject({
      analyzeRecall: 0.5,
      analyzePrecision: 0.5,
      mapValidity: 0.5,
      analyzeErrors: 1,
      mapErrors: 1,
    });
  });

  it('gives a null cost when no call has a price', () => {
    const noPrice = { ...mapOk(true), costUsd: null };
    const summary = summarize(
      results([
        screen('a', {
          analyze: { ...analyzeOk(1, 1), costUsd: null },
          map: noPrice,
          judge: { ...judgeOk, costUsd: null },
        }),
      ]),
    );
    expect(summary.costUsd).toBeNull();
  });

  it('gives zeros for no screens', () => {
    expect(summarize(results([]))).toMatchObject({ screens: 0, analyzeRecall: 0, mapValidity: 0 });
  });
});

describe('results files', () => {
  it('writes screens in the order of their ids, and reads them back', () => {
    const directory = mkdtempSync(join(tmpdir(), 'results-'));
    const path = join(directory, '2026-12-06-p-m.json');
    writeResults(path, results([screen('b'), screen('a')]));
    expect(readResults(path).screens.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('says clearly that a file of an old format must be made again', () => {
    const directory = mkdtempSync(join(tmpdir(), 'results-'));
    const path = join(directory, '2026-12-06-p-m.json');
    writeFileSync(path, JSON.stringify({ version: 1 }));
    expect(() => readResults(path)).toThrow('old format');
  });

  it('rejects a file with a field that the schema does not know', () => {
    expect(() => resultsSchema.parse({ ...results([]), extra: 1 })).toThrow();
  });

  it('finds the newest file by name', () => {
    const directory = mkdtempSync(join(tmpdir(), 'results-'));
    for (const name of ['2026-12-01-p-m.json', '2026-12-06-p-m.json', 'notes.txt'])
      writeFileSync(join(directory, name), '{}');
    expect(latestResultsPath(directory)).toBe(join(directory, '2026-12-06-p-m.json'));
  });

  it('returns undefined when there is no file', () => {
    expect(latestResultsPath(join(tmpdir(), 'no-such-folder-for-results'))).toBeUndefined();
  });
});
