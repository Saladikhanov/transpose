# The model writes the component tree as JSON text, and we validate it

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

Map needs tools (decision [map-looks-up-components-with-tools](map-looks-up-components-with-tools.md)) and a component tree as the answer. The tree schema is recursive (`packages/manifest/src/schema.ts`). A response schema and tools together are not reliable on every model, and some models reject a recursive schema.

## Decision

A request with tools has no response schema. The provider asks for JSON text. It strips a Markdown fence, parses the text, and returns the parsed value, or the raw text when it is not JSON. The caller validates the value with `validateTree` and repairs it (rule ai-layer 3). A request cannot have both a schema and tools; the provider throws.

The spike on 2026-12-01 (Gemini `gemini-flash-lite-latest`, our sign-in plan, 2 manual runs; the script is not in the repo, so the numbers cannot be repeated in CI):

- Tools with a JSON text answer: 8 tool calls in 2 model steps (the model called them in parallel), the tree was valid on the first try, 1.7 s and 2.2 s in total.
- Tools with `Output.object` and a loose schema: it ran, but the model put its reasoning into the `component` string, so the answer was unusable.
- `parsePartialJson` of the AI SDK gives a partial value from growing text (states `repaired-parse`, then `successful-parse`).

## Alternatives considered

- **Pass the recursive tree schema to the provider.** Rejected: it is not allowed together with tools in our provider, and a provider may reject a recursive schema. We did not test the recursive schema in the spike.
- **A loose schema (any object) with tools.** Rejected: the spike gave unusable output.

## Consequences

**Positive**

- One path for all providers: text in, JSON out, our validation.
- The errors that the repair prompt gets come from `validateTree`, with JSON paths.

**Negative**

- No schema check by the provider; a wrong answer costs a repair call.
- Tokens of a multi-step call that fails are not recorded (the row has null tokens), as for Analyze today.
- The spike is 2 runs on one provider. The evals in week 4 show the real rate of valid first answers.

## Conditions for review

Review if a provider supports tools with a schema reliably, or if the first-answer validity in the evals is low.

## See also

- [map-looks-up-components-with-tools](map-looks-up-components-with-tools.md)
- [model-writes-json-not-code](model-writes-json-not-code.md)
