# One text-only model call proposes the links of a flow

- **Status:** Accepted
- **Date:** 2026-12-07
- **Spec:** 001-flows

## Context

After Map, the person needs links between screens. A person can draw each link by hand, but a model can propose most of them from the headings and the controls of each screen.

## Decision

One call for the whole flow, with text only: for each screen, its position, its first heading and the controls from `clickableNodes`. The model answers with a list of links and a reason for each. The server drops a link when the screen or the control does not exist, and says how many it dropped. The links are proposals. They are saved and used only after the person confirms them (rule ai-layer 5).

## Alternatives considered

- **A rule from Analyze** (a `primary` element leads to the next screen). Rejected: it misses secondary links and links back.
- **A vision call with all screenshots.** Rejected: more tokens and a larger request, and the component trees already hold the text and the controls.

## Consequences

**Positive**

- One request on the free tier, with no image.
- The model sees the real controls, so it cannot link to a control that does not exist (the server checks too).

**Negative**

- The model can propose a wrong link. The person must check each one.
- No eval yet: exception to rule ai-layer 9 until the flow dataset exists (plan 008).

## Conditions for review

Review when the flow eval exists (plan 009), or when a rule gives the same links.

## See also

- [plan 008](../plans/008-flows.md)
- [two-step-pipeline](two-step-pipeline.md)
