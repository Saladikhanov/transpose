# The eval screens are written as HTML, and the labels come from the HTML

- **Status:** Accepted
- **Date:** 2026-12-06
- **Spec:** 000-mvp

## Context

The Analyze eval needs 20 screenshots with the right answer for each. Real product screens bring privacy and licence problems, and someone must label them by hand. The screens go to a model on a free tier that may keep the data.

## Decision

Each screen is a small HTML file in `evals/dataset/<id>/screen.html`. A script takes the screenshot with Playwright and reads the label from the same file, from `data-region` and `data-el` attributes. The label stores the hash of the HTML, and a test fails when the label is out of date.

- The HTML does not use the Acme DS. It uses plain HTML with different looks (light, dark, dense, card, serif), so the eval does not only measure our own components.
- The script fails when visible text is outside a marked element, so the label cannot miss text that the picture shows.
- The screens are invented. They include three languages besides English: Portuguese, German and Ukrainian.

## Alternatives considered

- **Real screenshots, labelled by hand.** Rejected: privacy and licence risk, and many hours of work with room for mistakes.
- **Screens built with the DS.** Rejected: the eval would measure how well the model reads our own style.
- **Screens made by a model.** Rejected: the label would depend on a model, and a model grading a model hides errors.

## Consequences

**Positive**

- The label is exact and costs no hand work. A change to a screen updates the label in one command.
- The data is safe to send to a free tier and to commit.

**Negative**

- Screens made from HTML look cleaner than real screenshots (no compression, no blur, no odd layouts). The numbers are a baseline, not a promise for real screenshots.
- The label says what the HTML says. A choice such as "is this row one list item or three texts" is made by us and written in `evals/README.md`.

## Conditions for review

Review when the scores are near 1.0 for every model (the set is too easy), or when real screenshots are allowed in the repo.

## See also

- [plan 007](../plans/007-evals.md)
