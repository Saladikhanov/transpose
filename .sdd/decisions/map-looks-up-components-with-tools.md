# Map finds components with two tools, not with the whole manifest in the prompt

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

Map must choose DS components for a plan. The manifest is about 35 000 characters (about 9 000 tokens), which fits in a prompt. The spec names two tools: `searchComponents` and `getComponentDocs`. A large DS (150 or more components, about 65 000 tokens) still fits a context window, but it costs more and answers slower on every call, and accuracy can drop. The manifest-vs-RAG eval in week 5 must compare both ways.

## Decision

The system prompt has an index of the DS: one line per component. Map has two tools over the manifest: `searchComponents(query)` (up to 5 components) and `getComponentDocs(name)` (the full entry). The prompt tells the model to call `getComponentDocs` before it uses a component. The loop is limited to 12 model steps.

The owner chose this on 2026-12-01 (plan 005, question 2). The recommendation was the full manifest and no tools.

## Alternatives considered

- **The whole manifest in the prompt, no tools.** Simpler and cheaper for 20 components. Rejected for now: the spec wants tools, and variant A of the manifest-vs-RAG eval (week 5) needs a working variant B to compare against. The full-manifest prompt stays as variant A.

## Consequences

**Positive**

- The same Map works for a DS of any size.
- `tool.called` events show the person what the model looks up.

**Negative**

- More model steps, so more latency and tokens in the call, and a tool loop in the AI layer.
- A wrong tool result gives a wrong tree. The tools are tested alone.

## Conditions for review

Review after the manifest-vs-RAG eval: if the full manifest is as good and cheaper at 20 components, use it for small design systems.

## See also

- [map-validates-after-the-model](map-validates-after-the-model.md)
- [two-step-pipeline](two-step-pipeline.md)
