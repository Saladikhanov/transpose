import { describe, expect, it } from 'vitest';
import { readThresholds } from './thresholds.ts';

describe('thresholds.json', () => {
  const thresholds = readThresholds();

  it('has the targets of the spec (section 9)', () => {
    expect(thresholds.target).toEqual({ analyzeRecall: 0.85, analyzePrecision: 0.8, mapValidity: 1 });
  });

  it('has a floor that is not above the target', () => {
    expect(thresholds.floor.analyzeRecall).toBeLessThanOrEqual(thresholds.target.analyzeRecall);
    expect(thresholds.floor.analyzePrecision).toBeLessThanOrEqual(thresholds.target.analyzePrecision);
    expect(thresholds.floor.mapValidity).toBeLessThanOrEqual(thresholds.target.mapValidity);
  });
});
