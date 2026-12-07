import { loadPrompt, runStructured, MemoryTraceSink, type AiProvider, type RunEvent } from '@transpose/ai';
import { z } from 'zod';

/** The model that scores the pictures when `AI_MODEL_JUDGE` is not set. It is not the model that maps (decision `judge-model-differs-from-mapper`). */
export const DEFAULT_JUDGE_MODEL = 'gemini-3.1-flash-lite';

const itemSchema = z.strictObject({ score: z.number().int().min(1).max(5), reason: z.string() });

/** What the judge answers: a score from 1 to 5 and a short reason for each item of the checklist. */
export const judgeAnswerSchema = z.strictObject({
  hierarchy: itemSchema,
  grouping: itemSchema,
  order: itemSchema,
  text: itemSchema,
});

export type JudgeAnswer = z.infer<typeof judgeAnswerSchema>;

/** The items of the checklist, in the order of the prompt. */
export const JUDGE_ITEMS = ['hierarchy', 'grouping', 'order', 'text'] as const;

/** The mean of the four scores. */
export function meanScore(answer: JudgeAnswer): number {
  return JUDGE_ITEMS.reduce((total, item) => total + answer[item].score, 0) / JUDGE_ITEMS.length;
}

/** What one judge call gave: the answer and what it cost. */
export interface JudgeOutcome {
  readonly answer: JudgeAnswer;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly latencyMs: number;
  readonly retries: number;
}

/**
 * Asks the judge to score one image that has the original on the left and the rebuilt screen on the right.
 * The call goes through `runStructured`, so it has a time limit, a retry on 429 and 503, and a price.
 * It throws when the answer does not match the schema, or when the call fails.
 */
export async function askJudge(options: {
  readonly provider: AiProvider;
  readonly model: string;
  readonly image: Uint8Array;
  readonly timeoutMs: number;
}): Promise<JudgeOutcome> {
  const system = loadPrompt('judge');
  const request = loadPrompt('judge-request');
  const events = runStructured({
    provider: options.provider,
    request: {
      model: options.model,
      system: system.text,
      prompt: request.text,
      image: { data: options.image, mimeType: 'image/png' },
      schema: judgeAnswerSchema,
      maxOutputTokens: 1200,
    },
    trace: { step: 'judge', screenId: null, promptName: system.name, promptVersion: system.version },
    sink: new MemoryTraceSink(),
    signal: AbortSignal.timeout(options.timeoutMs + 5000),
    timeoutMs: options.timeoutMs,
  });
  let retries = 0;
  let result: Extract<RunEvent, { type: 'result' }> | undefined;
  for await (const event of events) {
    if (event.type === 'retry') retries += 1;
    if (event.type === 'result') result = event;
  }
  if (result === undefined) throw new Error('The judge gave no answer.');
  return {
    answer: judgeAnswerSchema.parse(result.object),
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    costUsd: result.costUsd,
    latencyMs: result.latencyMs,
    retries,
  };
}
