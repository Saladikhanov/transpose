import { Inject, Injectable } from '@nestjs/common';
import {
  AiCallError,
  loadPrompt,
  renderPrompt,
  runStructured,
  type AiSetup,
  type TraceSink,
} from '@transpose/ai';
import { AI_SETUP, TRACE_SINK } from '../ai/ai.module.ts';
import { CONFIG, type Config } from '../config.ts';
import { errorMessage, previousAnswer, Totals, versionOf } from './ai-helpers.ts';
import type { EventDraft } from './event-draft.ts';
import { checkLinks, describeScreens, type FlowScreen } from './links-check.ts';

const MAX_REPAIRS = 2;
const MAX_OUTPUT_TOKENS = 4000;
const MAX_PREVIOUS_CHARS = 20_000;

/**
 * Proposes the links of a flow (plan 008, PR C): one call that gets only text, with up to 2 repairs.
 * The trace row is kept on the first screen of the flow, because a call has no single screen.
 * Nothing is saved here. The person confirms the links in a separate request.
 */
@Injectable()
export class LinksService {
  constructor(
    @Inject(AI_SETUP) private readonly ai: AiSetup,
    @Inject(TRACE_SINK) private readonly sink: TraceSink,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private async call(
    screenId: string,
    text: string,
    prompt: { readonly system: string; readonly name: string; readonly version: string },
    repairs: number,
    signal: AbortSignal,
    totals: Totals,
  ): Promise<unknown> {
    for await (const event of runStructured({
      provider: this.ai.provider,
      request: {
        model: this.ai.models.links,
        system: prompt.system,
        prompt: text,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
      trace: {
        step: 'links',
        screenId,
        promptName: prompt.name,
        promptVersion: prompt.version,
        repairs,
      },
      sink: this.sink,
      signal,
      timeoutMs: this.config.AI_TIMEOUT_MS,
    })) {
      if (event.type === 'result') {
        totals.add(event.usage, event.costUsd);
        return event.object;
      }
    }
    throw new AiCallError('error', true, 'The model stream ended without a result.');
  }

  async *propose(screens: readonly FlowScreen[], signal: AbortSignal): AsyncGenerator<EventDraft> {
    const started = performance.now();
    const totals = new Totals();
    const firstScreenId = screens[0]?.id ?? '';
    yield { type: 'step.started', step: 'links' };

    try {
      const system = loadPrompt('links');
      const request = loadPrompt('links-request');
      const repair = loadPrompt('links-repair');
      const screensText = describeScreens(screens);
      let answer = await this.call(
        firstScreenId,
        renderPrompt(request, { screens: screensText }),
        { system: system.text, name: system.name, version: versionOf(system, request) },
        0,
        signal,
        totals,
      );

      let verdict = checkLinks(answer, screens);
      for (let repairs = 1; !verdict.ok; repairs += 1) {
        if (repairs > MAX_REPAIRS) {
          yield {
            type: 'error',
            message: 'The model could not propose valid links after 2 repairs. Try again.',
            retryable: true,
          };
          return;
        }
        yield { type: 'repair.attempt', attempt: repairs };
        answer = await this.call(
          firstScreenId,
          renderPrompt(repair, {
            screens: screensText,
            previous: previousAnswer(answer, MAX_PREVIOUS_CHARS),
            errors: verdict.lines.join('\n'),
          }),
          { system: system.text, name: repair.name, version: versionOf(system, repair) },
          repairs,
          signal,
          totals,
        );
        verdict = checkLinks(answer, screens);
      }

      yield { type: 'links.proposed', links: verdict.links, dropped: verdict.dropped };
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
      yield { type: 'error', message: errorMessage(error, firstScreenId, 'links'), retryable: true };
    }
  }
}
