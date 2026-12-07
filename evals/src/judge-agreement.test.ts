import { describe, expect, it } from 'vitest';
import { judgeAgreement, type HumanScores } from './judge-agreement.ts';
import { results, screen } from './result-fixtures.ts';
import type { JudgeResult } from './results.ts';

const judged = (score: number): JudgeResult => ({
  status: 'ok',
  hierarchy: score,
  grouping: score,
  order: score,
  text: score,
  mean: score,
  reasons: { hierarchy: 'r', grouping: 'r', order: 'r', text: 'r' },
  inputTokens: 1,
  outputTokens: 1,
  costUsd: null,
  modelMs: 1,
  retries: 0,
  attempts: 1,
});
const person = (score: number | null) => ({ hierarchy: score, grouping: score, order: score, text: score });
const human = (screens: HumanScores['screens']): HumanScores => ({ note: 'n', screens });

describe('judgeAgreement', () => {
  it('measures the mean difference and the share within one point', () => {
    const file = results([screen('a', { judge: judged(4) }), screen('b', { judge: judged(5) })]);
    const agreement = judgeAgreement(file, human({ a: person(4), b: person(2) }));
    expect(agreement).toEqual({ screens: 2, items: 8, meanDifference: 1.5, withinOne: 0.5 });
  });

  it('skips items that the person has not scored, and screens that the judge could not score', () => {
    const file = results([
      screen('a', { judge: judged(4) }),
      screen('b', { judge: { status: 'skipped', reason: 'r' } }),
    ]);
    const agreement = judgeAgreement(file, human({ a: { ...person(3), text: null }, b: person(5) }));
    expect(agreement).toMatchObject({ screens: 1, items: 3, meanDifference: 1, withinOne: 1 });
  });

  it('is undefined when nothing was scored', () => {
    expect(
      judgeAgreement(results([screen('a', { judge: judged(4) })]), human({ a: person(null) })),
    ).toBeUndefined();
  });
});
