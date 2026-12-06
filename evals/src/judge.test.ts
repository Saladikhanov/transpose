import { FakeProvider } from '@transpose/ai';
import { describe, expect, it } from 'vitest';
import { askJudge, judgeAnswerSchema, meanScore } from './judge.ts';

const item = (score: number) => ({ score, reason: 'Short reason.' });
const answer = { hierarchy: item(5), grouping: item(4), order: item(3), text: item(4) };
const image = new Uint8Array([1, 2, 3]);

describe('judgeAnswerSchema', () => {
  it('accepts a score from 1 to 5 for each item', () => {
    expect(judgeAnswerSchema.parse(answer)).toEqual(answer);
  });

  it.each([0, 6, 2.5])('rejects the score %s', (score) => {
    expect(judgeAnswerSchema.safeParse({ ...answer, text: item(score) }).success).toBe(false);
  });

  it('rejects an answer with a missing item or an extra one', () => {
    expect(judgeAnswerSchema.safeParse({ ...answer, text: undefined }).success).toBe(false);
    expect(judgeAnswerSchema.safeParse({ ...answer, color: item(3) }).success).toBe(false);
  });
});

describe('meanScore', () => {
  it('is the mean of the four scores', () => {
    expect(meanScore(answer)).toBe(4);
  });
});

describe('askJudge, two pairs', () => {
  const pairs = [
    { name: 'a faithful rebuild', scores: [5, 5, 5, 5], mean: 5 },
    { name: 'a broken rebuild', scores: [1, 1, 1, 1], mean: 1 },
  ];
  it.each(pairs)('scores $name', async ({ scores, mean }) => {
    const [hierarchy = 1, grouping = 1, order = 1, text = 1] = scores;
    const reply = {
      hierarchy: item(hierarchy),
      grouping: item(grouping),
      order: item(order),
      text: item(text),
    };
    const provider = new FakeProvider(() => ({ kind: 'object', partials: [], object: reply }));
    const outcome = await askJudge({ provider, model: 'm', image, timeoutMs: 5000 });
    expect(meanScore(outcome.answer)).toBe(mean);
    expect(outcome.answer.text.reason).toBe('Short reason.');
  });
});

describe('askJudge', () => {
  it('sends the picture and the judge prompt, and returns the parsed answer', async () => {
    const seen: { model: string; system: string | undefined; hasImage: boolean }[] = [];
    const provider = new FakeProvider((request) => {
      seen.push({ model: request.model, system: request.system, hasImage: request.image !== undefined });
      return { kind: 'object', partials: [], object: answer };
    });
    const outcome = await askJudge({ provider, model: 'judge-model', image, timeoutMs: 5000 });
    expect(outcome.answer).toEqual(answer);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.model).toBe('judge-model');
    expect(seen[0]?.hasImage).toBe(true);
    expect(seen[0]?.system).toContain('hierarchy');
  });

  it('throws when the answer does not match the schema', async () => {
    const provider = new FakeProvider(() => ({
      kind: 'object',
      partials: [],
      object: { ...answer, order: item(9) },
    }));
    await expect(askJudge({ provider, model: 'm', image, timeoutMs: 5000 })).rejects.toThrow();
  });
});
