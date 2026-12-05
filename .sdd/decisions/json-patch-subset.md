# Patches use three operations of JSON Patch, applied by our own code

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

A chat edit changes a component tree. The spec says the model returns a JSON Patch, not a new tree, so the diff is small and a person can check it (F8). A model is not fully reliable, so the format must give a patch little power.

## Decision

A patch is a list of operations in the style of JSON Patch (RFC 6902), on the component tree. Only `add`, `remove` and `replace` are allowed. A path is a JSON Pointer (`/children/2/props/variant`), with `~0` and `~1` escapes. `add` into a list takes an index or `-` for the end. A patch has 1 to 20 operations and at most 20 000 characters as JSON. `parsePatch` checks a value from a model and never throws, also for a value nested too deep to read.

`applyPatch` (`packages/manifest/src/patch.ts`, about 80 lines) works on a copy and never changes its input. It stops at the first operation that fails and says which one. It refuses the keys `__proto__`, `constructor` and `prototype`. It does not check the new tree: the caller runs `validateTree`.

## Alternatives considered

- **The `fast-json-patch` library.** Rejected: it does the whole RFC, with `move`, `copy` and `test`, which we forbid, and it is one more dependency (rule code-organisation 6). It also does not stop the keys that cause prototype pollution unless we add checks.
- **The model returns the whole new tree.** Rejected: a person cannot check a big tree, and the model may change parts that it should not.

## Consequences

**Positive**

- The format is small, and the model gets a short prompt rule for it.
- `move` and `copy` cannot take a part of the tree out of the selected element.
- The code is ours, tested next to `validateTree`.

**Negative**

- Our code is not the whole RFC. A patch from another tool may use `move`, and we refuse it.
- A model must count indexes after earlier operations. The repair loop sends the failing operation back.

## Conditions for review

Review if the evals show that models often fail on index counting, or if a feature needs `move` (reordering).

## See also

- [edit-patches-stay-in-the-selected-node](edit-patches-stay-in-the-selected-node.md)
- [component-tree-format](component-tree-format.md)
