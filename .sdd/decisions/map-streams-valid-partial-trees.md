# Map streams only partial trees that pass validation

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

The owner chose a half-built preview during Map (plan 005, question 3). The model writes JSON text, so a partial value can have a half-written node or a cut text. A tree like that shows a wrong label for a moment, or a placeholder where a node is not yet complete.

## Decision

The API keeps the partial values from the model, and sends a `map.partial` event only for a tree that is safe to show:

1. `pruneToComplete` cuts the last item of every `children` list and every slot that is still being written. Parts inside that item stay when they are complete. The item itself stays only when it is valid alone (a `Text` with no text yet is not). An open `props` and a leaf with no `children` yet are removed.
2. The pruned tree must pass `validateTree` with the manifest.
3. It must differ from the last tree sent, and come at least 150 ms after it.

`map.done` carries the final tree and replaces the preview, as `screen.done` does for Analyze. A repair call sends no partial trees.

The logic is in `packages/ai` (`PartialTrees`), so it is tested next to `parsePartialJson`.

## Alternatives considered

- **Send every partial value.** Rejected: the person would see cut text and half-written nodes.
- **Stream nothing and show a spinner.** The recommendation of the plan; the owner chose streaming. Kept as the fallback if a provider cannot give partial values.

## Consequences

**Positive**

- The preview only grows, and every step is a valid screen.
- The browser needs no pruning logic; it renders what it gets.

**Negative**

- The model writes keys in order (`component`, `props`, `children`). A different order delays the first partial tree.
- A node appears when it is complete, not letter by letter. A node that needs children (13 of 20 components) is invisible until its first child is complete.
- With a model that sends large chunks, there can be few partial trees. The final `map.done` always carries the whole tree.

## Conditions for review

Review if a model often writes `children` before `props`, or if the first partial tree comes late in the evals.

## See also

- [map-validates-after-the-model](map-validates-after-the-model.md)
- [component-tree-format](component-tree-format.md)
