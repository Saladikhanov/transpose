import { Inject, Injectable } from '@nestjs/common';
import {
  AiCallError,
  issuesToLines,
  loadPrompt,
  renderPrompt,
  runStructured,
  type AiSetup,
  type Prompt,
  type TraceSink,
  type Usage,
} from '@transpose/ai';
import { semanticTreeSchema, type SemanticTree, type StreamEvent } from '@transpose/events';
import { AI_SETUP, TRACE_SINK } from '../ai/ai.module.ts';
import { CONFIG, type Config } from '../config.ts';
import { ProjectsService, type StoredScreen } from './projects.service.ts';
import { StreamedElements, type FoundItem } from './streamed-elements.ts';

/** An event before the controller gives it its sequence id. */
export type AnalyzeEvent = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'id'>
    : never
  : never;

const MAX_REPAIRS = 2;
const MAX_OUTPUT_TOKENS = 8000;
const MAX_PREVIOUS_CHARS = 4000;

interface CallResult {
  readonly object: unknown;
  readonly callId: string;
}

/** One model call: the system prompt, the user text, and what the trace row says about them. */
interface CallSpec {
  readonly system: Prompt;
  readonly text: string;
  readonly promptName: string;
  readonly promptVersion: string;
  readonly repairs: number;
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

/** The previous answer as text for the repair prompt, cut to a size the prompt can carry. */
function previousAnswer(object: unknown): string {
  const text = typeof object === 'string' ? object : JSON.stringify(object);
  return text.length > MAX_PREVIOUS_CHARS ? `${text.slice(0, MAX_PREVIOUS_CHARS)} [cut]` : text;
}

/** The trace version of a call that uses several prompt files: `analyze@1,analyze-request@1`. */
const versionOf = (...prompts: Prompt[]) =>
  prompts.map((prompt) => `${prompt.name}@${prompt.version}`).join(',');

function toEvent(screenId: string, item: FoundItem): AnalyzeEvent {
  return item.type === 'region'
    ? { type: 'region.found', screenId, region: item.region }
    : { type: 'element.found', screenId, regionId: item.regionId, element: item.element };
}

/** Says what went wrong in words for the person. Every error shows Retry (plan 004, Behaviour 3). */
function errorMessage(error: unknown, screenId: string): string {
  if (error instanceof AiCallError) {
    if (error.status === 'timeout') return 'The model did not answer in time. Try again.';
    return error.retryable
      ? 'The model is busy. Try again in a minute.'
      : 'The model could not read this screenshot. Try again.';
  }
  console.error(`Analyze failed for screen ${screenId}.`, error);
  return 'Something went wrong on our side. Try again.';
}

/**
 * Reads one screenshot into a semantic tree and streams what it finds (plan 004, PR C).
 * Only the first call streams regions and elements. A repair runs without streaming;
 * `screen.done` carries the final tree, which replaces what was streamed (see `streamEventSchema`).
 */
@Injectable()
export class AnalyzeService {
  constructor(
    @Inject(AI_SETUP) private readonly ai: AiSetup,
    @Inject(TRACE_SINK) private readonly sink: TraceSink,
    @Inject(CONFIG) private readonly config: Config,
    private readonly projects: ProjectsService,
  ) {}

  private async *call(
    screen: StoredScreen,
    spec: CallSpec,
    signal: AbortSignal,
    totals: Totals,
    tracker: StreamedElements,
  ): AsyncGenerator<AnalyzeEvent, CallResult> {
    for await (const event of runStructured({
      provider: this.ai.provider,
      request: {
        model: this.ai.models.analyze,
        system: spec.system.text,
        prompt: spec.text,
        image: { data: screen.data, mimeType: screen.mimeType },
        schema: semanticTreeSchema,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
      trace: {
        step: 'analyze',
        screenId: screen.id,
        promptName: spec.promptName,
        promptVersion: spec.promptVersion,
        repairs: spec.repairs,
      },
      sink: this.sink,
      signal,
      timeoutMs: this.config.AI_TIMEOUT_MS,
    })) {
      if (event.type === 'retry') yield { type: 'retry', attempt: event.attempt, delayMs: event.delayMs };
      if (event.type === 'partial' && spec.repairs === 0) {
        for (const item of tracker.next(event.value)) yield toEvent(screen.id, item);
      }
      if (event.type === 'result') {
        totals.add(event.usage, event.costUsd);
        return { object: event.object, callId: event.callId };
      }
    }
    throw new AiCallError('error', true, 'The model stream ended without a result.');
  }

  async *analyze(screen: StoredScreen, signal: AbortSignal): AsyncGenerator<AnalyzeEvent> {
    const started = performance.now();
    const totals = new Totals();
    const tracker = new StreamedElements();
    yield { type: 'step.started', step: 'analyze' };
    yield { type: 'screen.started', screenId: screen.id };

    try {
      const system = loadPrompt('analyze');
      const request = loadPrompt('analyze-request');
      const repair = loadPrompt('analyze-repair');
      let result = yield* this.call(
        screen,
        {
          system,
          text: request.text,
          promptName: system.name,
          promptVersion: versionOf(system, request),
          repairs: 0,
        },
        signal,
        totals,
        tracker,
      );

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
        const text = renderPrompt(repair, {
          previous: previousAnswer(result.object),
          errors: issuesToLines(parsed.error).join('\n'),
        });
        result = yield* this.call(
          screen,
          {
            system,
            text,
            promptName: repair.name,
            promptVersion: versionOf(system, repair),
            repairs: repairs + 1,
          },
          signal,
          totals,
          tracker,
        );
      }

      for (const item of tracker.next(tree, true)) yield toEvent(screen.id, item);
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
      yield { type: 'error', message: errorMessage(error, screen.id), retryable: true };
    }
  }
}
