# The visual judge is a different model from the mapper

- **Status:** Accepted
- **Date:** 2026-12-06
- **Spec:** 000-mvp

## Context

The visual judge scores the rebuilt screen against the original (hierarchy, grouping, order, text). A model tends to score its own output higher than the output of another model. The free tier of Gemini has a limit of 15 requests a minute, and the larger flash models timed out on a picture with two screens.

## Decision

The judge model is set by `AI_MODEL_JUDGE`. When it is not set, the default is `gemini-3.1-flash-lite`. The runner stops with an error when the judge model is the same as the Analyze or Map model. The results file records the judge model.

`gemini-flash-lite-latest` is an alias that moves. At the time of writing it points to a different model from `gemini-3.1-flash-lite`, and the run records the alias as the Map model. The check compares the names, not the models behind them. A reviewer who changes one name must read the other.

The judge is not in the gate. It enters the gate only after the owner scores 5 screens by hand and the agreement is close enough (plan 007, question 5).

Judge calls are not rows of `ai_calls` (rule ai-layer 6). The eval has no API route for them, so `runStructured` records them in memory. The results file keeps tokens, cost, latency and tries for each judge call.

## Alternatives considered

- **The same model as the mapper.** Rejected: self-preference makes the score higher than it should be.
- **A judge route in the API.** Rejected: it adds a route that only the eval uses.
- **A larger model for the judge.** Rejected for now: it timed out on the free tier.

## Consequences

**Positive**

- The judge score does not depend on the model that made the tree.

**Negative**

- A small model is a weak judge. The check by a person says how weak.
- Two models mean twice the requests against the free-tier limit.

## Conditions for review

Review when a paid key exists (PR A), or when the check by a person shows that the judge is not stable.

## See also

- [plan 007](../plans/007-evals.md)
- [rule ai-layer](../rules/ai-layer.md)
