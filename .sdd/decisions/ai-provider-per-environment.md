# The AI provider depends on the environment

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

Tests and CI must not spend money or depend on a network. The owner has no paid model key during development, and the development Mac has 8 GB of RAM, too little for a local vision model next to Docker and the dev servers. Evals and the demo need the model the product will use.

## Decision

`AI_PROVIDER` selects the provider:

| Environment         | Provider                                    | Key                                     |
| ------------------- | ------------------------------------------- | --------------------------------------- |
| Tests and CI        | `fake`                                      | none                                    |
| Local development   | `google` (Gemini free tier)                 | `GEMINI_API_KEY`                        |
| Evals (from week 4) | `google` now, `anthropic` when a key exists | `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` |
| Demo                | `anthropic` (Claude)                        | `ANTHROPIC_API_KEY`                     |

- All providers implement one small `AiProvider` interface in `packages/ai`. Gemini uses `@ai-sdk/google`; Claude will use the official `@anthropic-ai/sdk`.
- Results from Gemini free tier are not evidence for the demo model. Evals may run on the free tier while there is no paid key (plan 007). Every results file and `docs/evals.md` name the provider and the model that made the numbers. A Claude run is added when a key exists, and the two are compared.
- On 429 or 503, a call retries twice (1 s, 4 s), and only before the first partial output. Then it fails with a retryable error. There is no silent switch to another model, so every trace row names the model that answered.
- A model with no price in `packages/ai/src/prices.ts` records `cost_usd` as null, never a guess.

## Alternatives considered

- **Claude in development too.** Rejected for now: no key yet, and development calls would cost money.
- **A local model (Ollama).** Rejected: 8 GB of RAM is not enough next to Docker and the dev servers.
- **Fallback to another model on 503.** Rejected: results and traces would mix models without the person knowing.
- **One provider type from the Vercel AI SDK.** Rejected: Claude-specific features (effort, structured outputs, refusal handling) are best reached through the official SDK.

## Consequences

**Positive**

- Tests are free, fast and repeatable. CI needs no secret.
- The provider can change without code changes in the API.

**Negative**

- Development behaviour differs from the demo model. A prompt that works on Gemini can fail on Claude, so evals run on the evals provider.
- Gemini free tier is often busy: on 2026-12-01, `gemini-3.8-flash` answered 503 on most calls and `gemini-3.5-flash` timed out, while `gemini-flash-lite-latest` answered in about 1 s.

## Conditions for review

Review when a paid key is available for development, or when the free tier is too busy to develop with.
