import { Inject, Injectable } from '@nestjs/common';
import {
  AiCallError,
  issuesToLines,
  loadPrompt,
  runStructured,
  type AiSetup,
  type TraceSink,
  type Usage,
} from '@transpose/ai';
import { semanticTreeSchema, type SemanticTree, type StreamEvent } from '@transpose/events';
import { AI_SETUP, TRACE_SINK } from '../ai/ai.module.ts';
import { CONFIG, type Config } from '../config.ts';
import { ProjectsService, type StoredScreen } from './projects.service.ts';
import { StreamedElements } from './streamed-elements.ts';

/** An event before the controller gives it its sequence id. */
export type AnalyzeEvent = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'id'>
    : never
  : never;

const MAX_REPAIRS = 2;
const MAX_OUTPUT_TOKENS = 8000;

interface CallResult {
  readonly object: unknown;
  readonly callId: string;
}

/** Totals over every model call for one screen (first call and repairs). */
class Totals {
  inputTokens: number | null = 0;
  outputTokens: number | null = 0;
  costUsd: number | null = 0;

  add(usage: Usage, costUsd: number | null): void {
    this.inputTokens =
      this.inputTokens === null || usage.inputTokens === null ? null : this.inputTokens + usage.inputTokens;
    this.outputTokens =
      this.outputTokens === null || usage.outputTokens === null
        ? null
        : this.outputTokens + usage.outputTokens;
    this.costUsd = this.costUsd === null || costUsd === null ? null : this.costUsd + costUsd;
  }
}

/**
 * Reads one screenshot into a semantic tree and streams what it finds (plan 004, PR C).
 * Only the first call streams regions and elements. A repair runs without streaming;
 * `screen.done` carries the final tree, which replaces what was streamed.
 */
@Injectable()
export class AnalyzeService {
  constructor(
    @Inject(AI_SETUP) private readonly ai: AiSetup,
    @Inject(TRACE_SINK) private readonly sink: TraceSink,
    @Inject(CONFIG) private readonly config: Config,
    private readonly projects: ProjectsService,
  ) {}

  async *analyze(screen: StoredScreen, signal: AbortSignal): AsyncGenerator<AnalyzeEvent> {
    const prompt = loadPrompt('analyze');
    const started = performance.now();
    const totals = new Totals();
    const tracker = new StreamedElements();
    yield { type: 'step.started', step: 'analyze' };
    yield { type: 'screen.started', screenId: screen.id };

    const call = async function* (
      this: AnalyzeService,
      text: string,
      repairs: number,
    ): AsyncGenerator<AnalyzeEvent, CallResult> {
      for await (const event of runStructured({
        provider: this.ai.provider,
        request: {
          model: this.ai.models.analyze,
          system: prompt.text,
          prompt: text,
          image: { data: screen.data, mimeType: screen.mimeType },
          schema: semanticTreeSchema,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
        trace: {
          step: 'analyze',
          screenId: screen.id,
          promptName: prompt.name,
          promptVersion: prompt.version,
          repairs,
        },
        sink: this.sink,
        signal,
        timeoutMs: this.config.AI_TIMEOUT_MS,
      })) {
        if (event.type === 'retry') yield { type: 'retry', attempt: event.attempt, delayMs: event.delayMs };
        if (event.type === 'partial' && repairs === 0) {
          for (const item of tracker.next(event.value)) {
            yield item.type === 'region'
              ? { type: 'region.found', screenId: screen.id, region: item.region }
              : {
                  type: 'element.found',
                  screenId: screen.id,
                  regionId: item.regionId,
                  element: item.element,
                };
          }
        }
        if (event.type === 'result') {
          totals.add(event.usage, event.costUsd);
          return { object: event.object, callId: event.callId };
        }
      }
      throw new AiCallError('error', true, 'The model stream ended without a result.');
    }.bind(this);

    try {
      let result = yield* call('Read this screenshot.', 0);
      let tree: SemanticTree | undefined;
      for (let repairs = 0; tree === undefined; repairs += 1) {
        const parsed = semanticTreeSchema.safeParse(result.object);
        if (parsed.success) {
          tree = parsed.data;
          break;
        }
        if (repairs === MAX_REPAIRS) {
          await this.sink.markFallback(result.callId);
          yield {
            type: 'error',
            message: 'The model answer did not match the expected format after 2 repairs. Try again.',
            retryable: true,
          };
          return;
        }
        yield { type: 'repair.attempt', attempt: repairs + 1 };
        const errors = issuesToLines(parsed.error).join('\n');
        result = yield* call(
          `Read this screenshot. Your last answer did not match the schema:\n${errors}\nReturn the corrected JSON.`,
          repairs + 1,
        );
      }

      for (const item of tracker.next(tree, true)) {
        yield item.type === 'region'
          ? { type: 'region.found', screenId: screen.id, region: item.region }
          : { type: 'element.found', screenId: screen.id, regionId: item.regionId, element: item.element };
      }
      await this.projects.saveSemanticTree(screen.id, tree);
      yield { type: 'screen.done', screenId: screen.id, tree };
      yield {
        type: 'usage',
        inputTokens: totals.inputTokens,
        outputTokens: totals.outputTokens,
        costUsd: totals.costUsd,
        latencyMs: Math.round(performance.now() - started),
      };
      yield { type: 'done' };
    } catch (error) {
      if (error instanceof AiCallError && error.status === 'cancelled') return;
      const retryable = error instanceof AiCallError ? error.retryable : false;
      const message =
        error instanceof AiCallError && error.status === 'timeout'
          ? 'The model did not answer in time. Try again.'
          : retryable
            ? 'The model is busy. Try again in a minute.'
            : 'The model could not read this screenshot.';
      yield { type: 'error', message, retryable };
    }
  }
}
