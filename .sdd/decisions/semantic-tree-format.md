# Analyze returns a semantic tree that does not know the design system

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

Analyze reads a screenshot. Map (week 3) turns its output into DS components. The person reviews the output between the two steps (decision `two-step-pipeline`).

## Decision

Analyze returns a **semantic tree**: a screen title and summary, then regions in reading order, each with elements.

- Region `role`: `header`, `navigation`, `form`, `list`, `content`, `actions`, `footer`, `dialog`, `other`.
- Element `kind`: `heading`, `text`, `text-input`, `checkbox`, `radio`, `switch`, `select`, `button`, `link`, `image`, `icon`, `avatar`, `badge`, `list-item`, `divider`, `other`.
- `text` is copied from the screenshot; unreadable text is `""`. `label` holds an input's visible label. `emphasis: "primary"` marks the main action.
- No colors, fonts, sizes or positions.
- The zod schema lives in `packages/events`, so the API, the web app and the stream share it.

## Alternatives considered

- **Component names in Analyze.** Rejected: the vision step would need the DS, and the plan review would show components instead of intent.
- **Positions and sizes.** Rejected for the MVP: the DS decides layout; positions make the output larger and the review harder.
- **Free-form regions.** Rejected: a closed list of roles and kinds can be checked and evaluated.

## Consequences

**Positive**

- The review step speaks the person's language: "a button", not "`Button variant=primary`".
- Analyze can be evaluated alone (element recall per kind).

**Negative**

- A closed list loses detail. `other` covers it, and the list can grow with eval data.

## Conditions for review

Review when evals show many `other` elements, or when Map needs layout hints.

## See also

- [two-step-pipeline](two-step-pipeline.md)
