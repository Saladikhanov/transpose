import { Inject, Injectable } from '@nestjs/common';
import {
  AiCallError,
  loadPrompt,
  MAP_TOOL_NAMES,
  mapTools,
  PartialTrees,
  renderPrompt,
  runStructured,
  toolInputText,
  type AiSetup,
  type TraceSink,
} from '@transpose/ai';
import type { SemanticTree } from '@transpose/events';
import { componentIndex, validateTree } from '@transpose/manifest';
import { AI_SETUP, TRACE_SINK } from '../ai/ai.module.ts';
import { MANIFEST } from '../ai/manifest.ts';
import { CONFIG, type Config } from '../config.ts';
import { errorMessage, previousAnswer, Totals, versionOf } from './ai-helpers.ts';
import type { EventDraft } from './event-draft.ts';
import { ProjectsService } from './projects.service.ts';

const MAX_REPAIRS = 2;
const MAX_OUTPUT_TOKENS = 12_000;
const MAX_STEPS = 12;
const MAX_PREVIOUS_CHARS = 20_000;
const MAX_ERROR_LINES = 30;

type TreeJson = Extract<EventDraft, { type: 'map.partial' }>['tree'];

interface CallResult {
  readonly object: unknown;
  readonly callId: string;
}

/** One model call: the texts, what the trace row says about them, and whether the model may use tools. */
interface CallSpec {
  readonly system: string;
  readonly text: string;
  readonly promptName: string;
  readonly promptVersion: string;
  readonly repairs: number;
  readonly firstCall: boolean;
}

type Check = { readonly ok: true } | { readonly ok: false; readonly lines: string[] };

/** Checks what the model wrote against the manifest. The lines go into the repair prompt. */
function check(object: unknown): Check {
  if (typeof object === 'string') return { ok: false, lines: ['root: The answer is not valid JSON.'] };
  if (typeof object !== 'object' || object === null || Array.isArray(object)) {
    return { ok: false, lines: ['root: The answer must be one component node, as a JSON object.'] };
  }
  const result = validateTree(object, MANIFEST);
  if (result.ok) return { ok: true };
  const lines = result.errors.map((error) => `${error.path}: ${error.message}`);
  const shown = lines.slice(0, MAX_ERROR_LINES);
  if (lines.length > shown.length) shown.push(`and ${String(lines.length - shown.length)} more problems.`);
  return { ok: false, lines: shown };
}

const isNode = (object: unknown): object is Record<string, unknown> =>
  typeof object === 'object' && object !== null && !Array.isArray(object);

/**
 * Builds one screen in Acme DS from an approved plan, and streams what the model does (plan 005, PR C).
 * The first call may use the two tools and streams valid partial trees. A repair has no tools and no partial trees.
 * After 2 failed repairs, the last answer that was a tree is kept and `fallback` is set (rule ai-layer 3).
 */
@Injectable()
export class MapService {
  constructor(
    @Inject(AI_SETUP) private readonly ai: AiSetup,
    @Inject(TRACE_SINK) private readonly sink: TraceSink,
    @Inject(CONFIG) private readonly config: Config,
    private readonly projects: ProjectsService,
  ) {}

  private async *call(
    screenId: string,
    spec: CallSpec,
    signal: AbortSignal,
    totals: Totals,
  ): AsyncGenerator<EventDraft, CallResult> {
    const partials = spec.firstCall ? new PartialTrees(MANIFEST) : undefined;
    for await (const event of runStructured({
      provider: this.ai.provider,
      request: {
        model: this.ai.models.map,
        system: spec.system,
        prompt: spec.text,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        ...(spec.firstCall ? { tools: mapTools(MANIFEST), maxSteps: MAX_STEPS } : {}),
      },
      trace: {
        step: 'map',
        screenId,
        promptName: spec.promptName,
        promptVersion: spec.promptVersion,
        repairs: spec.repairs,
      },
      sink: this.sink,
      signal,
      timeoutMs: this.config.AI_TIMEOUT_MAP_MS,
    })) {
      if (event.type === 'retry') yield { type: 'retry', attempt: event.attempt, delayMs: event.delayMs };
      if (event.type === 'tool-call') {
        const name = MAP_TOOL_NAMES.find((candidate) => candidate === event.name);
        if (name !== undefined) yield { type: 'tool.called', name, input: toolInputText(event.input) };
      }
      if (event.type === 'partial' && partials !== undefined) {
        const tree = partials.next(event.value);
        if (tree !== undefined) yield { type: 'map.partial', screenId, tree: tree as TreeJson };
      }
      if (event.type === 'result') {
        totals.add(event.usage, event.costUsd);
        return { object: event.object, callId: event.callId };
      }
    }
    throw new AiCallError('error', true, 'The model stream ended without a result.');
  }

  async *map(screenId: string, plan: SemanticTree, signal: AbortSignal): AsyncGenerator<EventDraft> {
    const started = performance.now();
    const totals = new Totals();
    yield { type: 'step.started', step: 'map' };
    yield { type: 'screen.started', screenId };

    try {
      const system = loadPrompt('map');
      const request = loadPrompt('map-request');
      const repair = loadPrompt('map-repair');
      const planText = JSON.stringify(plan);
      const systemText = renderPrompt(system, { index: componentIndex(MANIFEST) });
      let result = yield* this.call(
        screenId,
        {
          system: systemText,
          text: renderPrompt(request, { tree: planText }),
          promptName: system.name,
          promptVersion: versionOf(system, request),
          repairs: 0,
          firstCall: true,
        },
        signal,
        totals,
      );

      let fallback = false;
      let lastNode: CallResult | undefined;
      for (let repairs = 0; ; repairs += 1) {
        if (isNode(result.object)) lastNode = result;
        const verdict = check(result.object);
        if (verdict.ok) break;
        if (repairs === MAX_REPAIRS) {
          fallback = true;
          break;
        }
        yield { type: 'repair.attempt', attempt: repairs + 1 };
        result = yield* this.call(
          screenId,
          {
            system: systemText,
            text: renderPrompt(repair, {
              plan: planText,
              previous: previousAnswer(result.object, MAX_PREVIOUS_CHARS),
              errors: verdict.lines.join('\n'),
            }),
            promptName: repair.name,
            promptVersion: versionOf(system, repair),
            repairs: repairs + 1,
            firstCall: false,
          },
          signal,
          totals,
        );
      }

      if (fallback) {
        if (lastNode === undefined) {
          yield {
            type: 'error',
            message: 'The model answer was not a component tree after 2 repairs. Try again.',
            retryable: true,
          };
          return;
        }
        result = lastNode;
        await this.sink.markFallback(result.callId);
      }
      await this.projects.saveComponentTree(screenId, result.object);
      yield { type: 'map.done', screenId, tree: result.object as TreeJson, fallback };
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
      yield { type: 'error', message: errorMessage(error, screenId, 'map'), retryable: true };
    }
  }
}
