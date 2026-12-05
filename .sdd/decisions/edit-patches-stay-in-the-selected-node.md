# A patch changes only the selected element, or adds one next to it

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

The first increment of chat edits is: select one element, write one instruction, get one patch (F8). The person checks the diff card for that element. A patch that changes other parts of the screen would be a surprise, and the person may not see it in the card.

## Decision

Every path of a patch must be the path of the selected element, or inside it. One exception: an `add` may put a new element in the same list as the selected element, next to it. Without this exception, "add a phone field under this one" would be impossible, because the new field belongs to the list of the parent. An `add` with a deeper or a higher path, a `replace` or a `remove` of a sibling, and any path elsewhere are refused. For the root element, every path is allowed.

`patchScopeErrors` checks this, before the patch is applied. Operations run in order, so the check follows the selected element: an `add` before it moves it one place on, and a `remove` of it leaves nothing selected (then only an `add` in the list is allowed). A check of paths as text only would let `[remove /a/1, replace /a/1]` change the next sibling. A refused patch goes back to the model as lines with the operation, at most 2 times (rule ai-layer 3).

## Alternatives considered

- **Let the model change any part of the screen.** Rejected for now: it is increment 2 of F8 (free instructions for the whole screen), and it needs its own checks and eval.
- **Only paths inside the selected element, with no exception.** Rejected: it forbids adding a field next to another one, which is the example in the spec.

## Consequences

**Positive**

- The diff card is the whole change. The person does not need to look for side effects.
- The check is plain code, not a model promise.

**Negative**

- To change a parent, the person must select the parent.
- A sibling `add` shifts the indexes of later siblings. This is correct, but the model must know it (the prompt says so).

## Conditions for review

Review when increment 2 of F8 starts (instructions for the whole screen).

## See also

- [json-patch-subset](json-patch-subset.md)
