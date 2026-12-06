import { describe, expect, it } from 'vitest';
import { PROMPTS, results, screen } from './result-fixtures.ts';
import { readOptions, reusableScreens, type RunInputs } from './resume.ts';

const now: RunInputs = {
  provider: 'google',
  models: { analyze: 'm1', map: 'm2', judge: 'm3' },
  prompts: PROMPTS,
  manifestHash: 'm'.repeat(64),
};
const earlier = results([screen('a')]);

describe('reusableScreens', () => {
  it('keeps the screens of a run with the same provider, models, prompts and manifest', () => {
    expect(reusableScreens(earlier, now)).toHaveLength(1);
  });

  it('keeps nothing when there is no earlier run', () => {
    expect(reusableScreens(undefined, now)).toEqual([]);
  });

  it.each([
    ['provider', { ...now, provider: 'anthropic' }],
    ['Analyze model', { ...now, models: { analyze: 'x', map: 'm2', judge: 'm3' } }],
    ['Judge model', { ...now, models: { analyze: 'm1', map: 'm2', judge: 'x' } }],
    ['Map model', { ...now, models: { analyze: 'm1', map: 'x', judge: 'm3' } }],
    ['prompt version', { ...now, prompts: { ...PROMPTS, map: { version: '3', hash: PROMPTS.map.hash } } }],
    ['prompt text', { ...now, prompts: { ...PROMPTS, map: { version: '2', hash: 'c'.repeat(64) } } }],
    ['manifest', { ...now, manifestHash: 'x'.repeat(64) }],
  ])('keeps nothing when the %s is not the same', (_name, changed) => {
    expect(reusableScreens(earlier, changed)).toEqual([]);
  });
});

describe('readOptions', () => {
  it('reads --only and --fresh', () => {
    expect(readOptions(['--only', 'login,checkout-mobile', '--fresh'])).toEqual({
      only: ['login', 'checkout-mobile'],
      fresh: true,
    });
  });

  it('runs all screens when there is no option', () => {
    expect(readOptions([])).toEqual({ only: undefined, fresh: false });
  });

  it('throws when --only has no ids', () => {
    expect(() => readOptions(['--only'])).toThrow('Give the screen ids after --only');
    expect(() => readOptions(['--only', '--fresh'])).toThrow('Give the screen ids after --only');
  });
});
