import { Inject, Injectable } from '@nestjs/common';
import {
  AiCallError,
  loadPrompt,
  MAP_TOOL_NAMES,
  mapTools,
  renderPrompt,
  runStructured,
  toolInputText,
  type AiSetup,
  type TraceSink,
} from '@transpose/ai';
import {
  applyPatch,
  componentIndex,
  parsePatch,
  patchScopeErrors,
  validateTree,
  valueAtPointer,
  type Patch,
} from '@transpose/manifest';
import { AI_SETUP, TRACE_SINK } from '../ai/ai.module.ts';
import { MANIFEST } from '../ai/manifest.ts';
import { CONFIG, type Config } from '../config.ts';
import { errorMessage, previousAnswer, Totals, versionOf } from './ai-helpers.ts';
import type { EventDraft } from './event-draft.ts';

const MAX_REPAIRS = 2;
const MAX_OUTPUT_TOKENS = 4000;
const MAX_STEPS = 12;
const MAX_PREVIOUS_CHARS = 20_000;
const MAX_ERROR_LINES = 30;
const MAX_SUMMARY_CHARS = 300;

type PatchJson = Extract<EventDraft, { type: 'patch.proposed' }>['patch'];

/** One model call: the texts, what the trace row says about them, and whether the model may use tools. */
interface CallSpec {
  readonly system: string;
  readonly text: string;
  readonly promptName: string;
  readonly promptVersion: string;
  readonly repairs: number;
  readonly withTools: boolean;
}

type Check =
  | { readonly ok: true; readonly summary: string; readonly patch: Patch }
  | { readonly ok: false; readonly lines: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Checks what the model wrote, in this order: it is a JSON object with a summary and a patch; the patch has the right
 * form; it stays inside the selected element; it can be applied; the new tree is valid for the manifest.
 * The lines go into the repair prompt. The tree that the patch makes is not kept: Apply is a separate request.
 */
export function checkEdit(object: unknown, tree: unknown, selected: string): Check {
  if (typeof object === 'string') return { ok: false, lines: ['answer: The answer is not valid JSON.'] };
  if (!isRecord(object)) {
    return { ok: false, lines: ['answer: The answer must be a JSON object with "summary" and "patch".'] };
  }
  const lines: string[] = [];
  const summary = typeof object['summary'] === 'string' ? object['summary'].trim() : '';
  if (summary === '') lines.push('summary: Write one short sentence that says what the patch does.');
  const parsed = parsePatch(object['patch']);
  if (!parsed.ok) {
    return { ok: false, lines: [...lines, ...parsed.error.split('\n').map((line) => `patch: ${line}`)] };
  }
  const outside = patchScopeErrors(parsed.patch, selected);
  if (outside.length > 0) return { ok: false, lines: [...lines, ...outside] };
  const applied = applyPatch(tree, parsed.patch);
  if (!applied.ok) return { ok: false, lines: [...lines, applied.error] };
  const valid = validateTree(applied.tree, MANIFEST);
  if (!valid.ok) {
    const problems = valid.errors.map((error) => `The tree after the patch, ${error.path}: ${error.message}`);
    lines.push(...problems.slice(0, MAX_ERROR_LINES));
  }
  if (lines.length > 0) return { ok: false, lines };
  return { ok: true, summary: summary.slice(0, MAX_SUMMARY_CHARS), patch: parsed.patch };
}

/**
 * Proposes a patch for one selected element of a built screen (plan 006, PR B).
 * The first call may use the two Map tools. A repair has no tools. After 2 failed repairs, the stream ends with an error
 * that can be retried: there is no half patch to show, so the screen is never changed here and `fallback` stays false.
 */
@Injectable()
export class EditService {
  constructor(
    @Inject(AI_SETUP) private readonly ai: AiSetup,
    @Inject(TRACE_SINK) private readonly sink: TraceSink,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private async *call(
    screenId: string,
    spec: CallSpec,
    signal: AbortSignal,
    totals: Totals,
  ): AsyncGenerator<EventDraft, unknown> {
    for await (const event of runStructured({
      provider: this.ai.provider,
      request: {
        model: this.ai.models.edit,
        system: spec.system,
        prompt: spec.text,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        ...(spec.withTools ? { tools: mapTools(MANIFEST), maxSteps: MAX_STEPS } : {}),
      },
      trace: {
        step: 'edit',
        screenId,
        promptName: spec.promptName,
        promptVersion: spec.promptVersion,
        repairs: spec.repairs,
      },
      sink: this.sink,
      signal,
      timeoutMs: this.config.AI_TIMEOUT_MS,
    })) {
      if (event.type === 'retry') yield { type: 'retry', attempt: event.attempt, delayMs: event.delayMs };
      if (event.type === 'tool-call') {
        const name = MAP_TOOL_NAMES.find((candidate) => candidate === event.name);
        if (name !== undefined) yield { type: 'tool.called', name, input: toolInputText(event.input) };
      }
      if (event.type === 'result') {
        totals.add(event.usage, event.costUsd);
        return event.object;
      }
    }
    throw new AiCallError('error', true, 'The model stream ended without a result.');
  }

  async *edit(
    screenId: string,
    tree: unknown,
    selected: string,
    instruction: string,
    signal: AbortSignal,
  ): AsyncGenerator<EventDraft> {
    const started = performance.now();
    const totals = new Totals();
    yield { type: 'step.started', step: 'edit' };
    yield { type: 'screen.started', screenId };

    try {
      const system = loadPrompt('edit');
      const request = loadPrompt('edit-request');
      const repair = loadPrompt('edit-repair');
      const systemText = renderPrompt(system, { index: componentIndex(MANIFEST) });
      const treeText = JSON.stringify(tree);
      let answer = yield* this.call(
        screenId,
        {
          system: systemText,
          text: renderPrompt(request, {
            tree: treeText,
            path: selected,
            node: JSON.stringify(valueAtPointer(tree, selected)),
            instruction,
          }),
          promptName: system.name,
          promptVersion: versionOf(system, request),
          repairs: 0,
          withTools: true,
        },
        signal,
        totals,
      );

      let verdict = checkEdit(answer, tree, selected);
      for (let repairs = 1; !verdict.ok; repairs += 1) {
        if (repairs > MAX_REPAIRS) {
          yield {
            type: 'error',
            message:
              'The model could not make a valid change after 2 repairs. Try again, or write the instruction in another way.',
            retryable: true,
          };
          return;
        }
        yield { type: 'repair.attempt', attempt: repairs };
        answer = yield* this.call(
          screenId,
          {
            system: systemText,
            text: renderPrompt(repair, {
              tree: treeText,
              path: selected,
              instruction,
              previous: previousAnswer(answer, MAX_PREVIOUS_CHARS),
              errors: verdict.lines.join('\n'),
            }),
            promptName: repair.name,
            promptVersion: versionOf(system, repair),
            repairs,
            withTools: false,
          },
          signal,
          totals,
        );
        verdict = checkEdit(answer, tree, selected);
      }

      yield {
        type: 'patch.proposed',
        screenId,
        summary: verdict.summary,
        patch: [...verdict.patch] as PatchJson,
      };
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
      yield { type: 'error', message: errorMessage(error, screenId, 'edit'), retryable: true };
    }
  }
}
