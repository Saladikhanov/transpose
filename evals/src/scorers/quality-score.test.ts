import { describe, expect, it } from 'vitest';
import { scoreQuality } from './quality-score.ts';

describe('scoreQuality', () => {
  it('passes with no violation and big targets', () => {
    expect(scoreQuality([], [{ name: 'Save', width: 44, height: 44 }])).toEqual({
      seriousViolations: 0,
      smallTargets: [],
      pass: true,
    });
  });

  it('counts serious and critical rules, not minor ones', () => {
    const score = scoreQuality(
      [
        { id: 'color-contrast', impact: 'serious' },
        { id: 'label', impact: 'critical' },
        { id: 'region', impact: 'moderate' },
        { id: 'other', impact: null },
        { id: 'unknown' },
      ],
      [],
    );
    expect(score).toMatchObject({ seriousViolations: 2, pass: false });
  });

  it('counts a rule once when it appears twice', () => {
    const score = scoreQuality(
      [
        { id: 'color-contrast', impact: 'serious' },
        { id: 'color-contrast', impact: 'serious' },
      ],
      [],
    );
    expect(score.seriousViolations).toBe(1);
  });

  it('lists a target that is too narrow or too short', () => {
    const score = scoreQuality(
      [],
      [
        { name: 'narrow', width: 43.9, height: 60 },
        { name: 'short', width: 60, height: 20 },
        { name: 'fine', width: 100, height: 44 },
      ],
    );
    expect(score.smallTargets.map((target) => target.name)).toEqual(['narrow', 'short']);
    expect(score.pass).toBe(false);
  });
});
