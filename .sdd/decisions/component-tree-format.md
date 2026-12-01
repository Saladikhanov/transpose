# A screen is a JSON component tree with props, named slots and children

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

Map, the renderer, codegen, chat edits and evals all pass screens between them. They need one format that the model can write, zod can check against the manifest, and a JSON Patch can change.

## Decision

A node is a string (text) or an object with four keys only:

```json
{ "component": "Panel", "props": { "title": "Billing" }, "slots": { "actions": [] }, "children": [] }
```

- `props` holds strings, numbers and booleans that the manifest allows.
- `slots` holds `ReactNode` props other than `children`, by name, as arrays of nodes.
- No functions, `className`, `style` or event handlers.
- `validateTree` returns every error with a JSON path, for example `children[1].props.tone`.

## Alternatives considered

- **Slots as props with node values.** Rejected: a prop value would then be a string or a tree, which is harder to validate and to patch.
- **No slots.** Rejected: Panel actions and dialog triggers could not be generated.
- **JSX text as the format.** Rejected: it cannot be validated against the manifest without a parser, and the model writes code (decision `model-writes-json-not-code`).

## Consequences

**Positive**

- One small format for the whole pipeline; easy to show, diff and patch.
- Every error points to one node, so the renderer can show a Placeholder there and render the rest.

**Negative**

- Interactive behaviour (handlers, state) is not in a tree. Generated screens are static until a developer adds it.

## Conditions for review

Review if the product must generate interactive behaviour, for example form submission.

## See also

- [model-writes-json-not-code](model-writes-json-not-code.md)
- [ds-props-only](ds-props-only.md)
