# Analyze and Map run for one screen after another

- **Status:** Accepted
- **Date:** 2026-12-07
- **Spec:** 001-flows

## Context

A flow has up to 5 screens. The free tier of Gemini allows about 15 requests a minute. One Map run can use up to 14 requests (12 steps and 2 repairs), and one Analyze run up to 3. This is read from the code and is not measured.

## Decision

The web app runs Analyze for screen 1, then for screen 2, and so on. **Build** runs Map in the same way. Each screen shows its own state, **Cancel** and **Try again**. A failed screen does not stop the next one.

## Alternatives considered

- **All screens at once.** Rejected: five runs in parallel would pass the request limit, and most would fail with "The model is busy".

## Consequences

**Positive**

- A flow stays within the free tier.
- The order of the states is easy to show: waiting, running, ready, failed.

**Negative**

- Five screens can take several minutes.

## Conditions for review

Review when a paid key exists (plan 007, PR A).

## See also

- [plan 008](../plans/008-flows.md)
- [model-per-stage](model-per-stage.md)
