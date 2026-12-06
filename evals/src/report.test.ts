import { describe, expect, it } from 'vitest';
import { renderReport } from './report.ts';
import { analyzeOk, mapOk, results, screen } from './result-fixtures.ts';
import type { Thresholds } from './thresholds.ts';

const thresholds: Thresholds = {
  note: 'n',
  target: { analyzeRecall: 0.85, analyzePrecision: 0.8, mapValidity: 1 },
  floor: { analyzeRecall: 0.5, analyzePrecision: 0.5, mapValidity: 0.5 },
};

describe('renderReport', () => {
  it('names the provider and the models, and gives the summary', () => {
    const text = renderReport(
      results([screen('a'), screen('b', { analyze: analyzeOk(0.6, 0.9), map: mapOk(false, 2) })]),
      thresholds,
    );
    expect(text).toContain('- **Provider:** google');
    expect(text).toContain('- **Analyze model:** m1');
    expect(text).toContain('| Analyze recall | 80.0% | 85.0% | 50.0% | below the target, above the floor |');
    expect(text).toContain('| Map validity | 50.0% | 100.0% | 50.0% | below the target, above the floor |');
    expect(text).toContain('| b | 60.0% | 90.0% | no | 2 | 0, 0 |');
  });

  it('says below the floor when a number is under it', () => {
    const text = renderReport(results([screen('a', { analyze: analyzeOk(0.1, 0.1) })]), thresholds);
    expect(text).toContain('| Analyze recall | 10.0% | 85.0% | 50.0% | below the floor |');
  });

  it('lists what Analyze got wrong and the errors', () => {
    const wrong = {
      ...analyzeOk(0.5, 0.5),
      missed: [{ kind: 'button', text: 'Go' }],
      extra: [{ kind: 'text', text: 'Hi' }],
    };
    const failed = {
      status: 'error' as const,
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      modelMs: 0,
      repairs: 0,
      retries: 0,
      message: 'Busy.',
    };
    const text = renderReport(results([screen('a', { analyze: wrong, map: failed })]), thresholds);
    expect(text).toContain('- a: missed button "Go"');
    expect(text).toContain('- a: extra text "Hi"');
    expect(text).toContain('- a, Map: Busy.');
    expect(text).toContain('| a | 50.0% | 50.0% | error | error | 0, 0 |');
  });

  it('shows no price when no call has one', () => {
    const noPrice = { ...mapOk(true), costUsd: null };
    const text = renderReport(
      results([screen('a', { analyze: { ...analyzeOk(1, 1), costUsd: null }, map: noPrice })]),
      thresholds,
    );
    expect(text).toContain('| Cost | no price |');
  });
});
