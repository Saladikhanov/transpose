# Decisions

Why Transpose is the way it is. A record explains a choice, the rejected alternatives, and what to know before you reverse it. It does not describe current behaviour.

Records are never deleted. To reverse a decision, mark the old record `Superseded by <slug>` and write a new one.

## Format

```markdown
# <the decision, as a statement>

- **Status:** Accepted | Superseded by <slug>
- **Date:** YYYY-MM-DD
- **Spec:** <spec id>
```

Then: `## Context`, `## Decision`, `## Alternatives considered`, `## Consequences` (**Positive**, **Negative**), `## Conditions for review`, `## See also`.

## Write a record when

The choice reaches beyond one package, and it is hard to reverse, has non-obvious trade-offs, or would confuse a new contributor.

## Index

| Record                                                                              | Topic         |
| ----------------------------------------------------------------------------------- | ------------- |
| [two-step-pipeline](two-step-pipeline.md)                                           | AI pipeline   |
| [model-writes-json-not-code](model-writes-json-not-code.md)                         | AI pipeline   |
| [radix-for-behaviour](radix-for-behaviour.md)                                       | Design system |
| [tokens-in-dtcg](tokens-in-dtcg.md)                                                 | Design system |
| [ds-props-only](ds-props-only.md)                                                   | Design system |
| [nestjs-api](nestjs-api.md)                                                         | Architecture  |
| [own-sse-events](own-sse-events.md)                                                 | Architecture  |
| [ai-calls-table-first](ai-calls-table-first.md)                                     | Observability |
| [version-derived-from-commits](version-derived-from-commits.md)                     | Delivery      |
| [ci-runs-affected-packages](ci-runs-affected-packages.md)                           | Delivery      |
| [model-per-stage](model-per-stage.md)                                               | Delivery      |
| [component-tree-format](component-tree-format.md)                                   | AI pipeline   |
| [semantic-tree-format](semantic-tree-format.md)                                     | AI pipeline   |
| [ai-provider-per-environment](ai-provider-per-environment.md)                       | AI pipeline   |
| [edit-patches-stay-in-the-selected-node](edit-patches-stay-in-the-selected-node.md) | Chat edits    |
| [eval-dataset-is-written-html](eval-dataset-is-written-html.md)                     | Evals         |
| [evals-gate-reads-committed-results](evals-gate-reads-committed-results.md)         | Evals         |
| [flow-links-live-outside-the-tree](flow-links-live-outside-the-tree.md)             | Flows         |
| [flow-runs-one-screen-at-a-time](flow-runs-one-screen-at-a-time.md)                 | Flows         |
| [json-patch-subset](json-patch-subset.md)                                           | Chat edits    |
| [judge-model-differs-from-mapper](judge-model-differs-from-mapper.md)               | Evals         |
| [links-are-proposed-by-the-model](links-are-proposed-by-the-model.md)               | Flows         |
| [map-looks-up-components-with-tools](map-looks-up-components-with-tools.md)         | AI pipeline   |
| [map-streams-valid-partial-trees](map-streams-valid-partial-trees.md)               | AI pipeline   |
| [map-validates-after-the-model](map-validates-after-the-model.md)                   | AI pipeline   |
| [preview-in-iframe](preview-in-iframe.md)                                           | Architecture  |
| [preview-selection-with-wrapper-nodes](preview-selection-with-wrapper-nodes.md)     | Chat edits    |
| [undo-in-the-browser](undo-in-the-browser.md)                                       | Chat edits    |
| [web-proxies-api](web-proxies-api.md)                                               | Architecture  |
