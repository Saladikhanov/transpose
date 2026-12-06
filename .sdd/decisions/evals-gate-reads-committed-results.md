# CI checks a committed results file and never calls a model

- **Status:** Accepted
- **Date:** 2026-12-06
- **Spec:** 000-mvp

## Context

Rule ai-layer 9 says a change to a prompt or a model needs eval results in the PR. A rule that no tool checks stays a promise. A live eval in CI has three problems: it costs money, it needs a secret, and a model does not give the same numbers twice.

## Decision

`pnpm --filter @transpose/evals eval` runs the eval and writes `evals/results/<date>-<provider>-<model>.json`. A test in `pnpm check` reads the newest results file and fails when:

- a screen of the dataset is missing, or a screen changed after the run;
- the version or the text of a prompt that Analyze or Map uses is not what the run used, or the component manifest is not the same;
- the label of a screen changed after the run (a hash of the label content, not only of the HTML);
- Analyze recall, Analyze precision or Map validity is below the floor in `evals/thresholds.json`.

`docs/evals.md` is made from the same file, and a test fails when it differs.

The floor and the target are two numbers. The target is the goal of the spec. The floor is what CI checks. It starts equal to the target, and it is lowered, with a reason in the file, only when the first run of a provider is below the target.

CI has no model key. A person runs the eval and commits the file.

The gate does not check the model name. A run may use any model, for example the one in a local `.env`, and the file and `docs/evals.md` say which. A reviewer reads the name. The gate also does not know the scorer code: a change to a scorer needs a new run by hand.

## Alternatives considered

- **Live eval in CI.** Rejected: cost, a secret in CI, and numbers that change between runs.
- **No gate.** Rejected: rule ai-layer 9 would depend on memory.
- **A manual workflow with a key in the repository secrets.** Rejected for now: the free tier of Gemini is enough, and there is no paid key.

## Consequences

**Positive**

- Every change to a prompt shows its effect in the diff of the results file.
- `pnpm check` needs no network.

**Negative**

- A person can commit a results file that was not made by the code. The file records the provider, the models and the prompt versions, and a reviewer can run the eval again.
- A change to a prompt forces a new run, even a change that cannot matter. The run costs time on the free tier.
- A file made by a free-tier model is not a result for the model of the demo. The report says which model made the numbers.

## Conditions for review

Review when a paid key exists and a run is cheap enough for CI, or when the gate blocks work often with no real change in quality.

## See also

- [plan 007](../plans/007-evals.md)
- [rule ai-layer](../rules/ai-layer.md)
