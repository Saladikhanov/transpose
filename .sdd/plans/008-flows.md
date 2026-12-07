# 008 · Flows

- **Spec:** 001-flows (part of 000-mvp, week 5)
- **Size:** Normal
- **Status:** Agreed 2026-12-07, after the owner's answers to questions 1 to 3

## Behaviour

When this work is done:

1. The person picks 1 to 5 screenshots. A list shows them in order. The person can move a screen up or down, and remove one. **Start** uploads them in that order. A list of 1 works as one screen works today, with one more click.
2. Analyze runs for each screen, one after another. Each screen shows its own progress, **Cancel** and **Try again**. A screen that fails does not stop the others.
3. The person reviews and approves the plan of each screen. A strip of screens switches between them.
4. **Build** runs Map for each approved screen, one after another. Each screen has its own preview, chat edits and Undo, as today.
5. After Map, the model proposes **links**: a control of one screen (a button) leads to another screen. The **flow map** shows the screens in order, with each proposed link as a line: "Screen 1 · Book → Screen 2". The person changes the target, removes a link, or confirms. Nothing is saved or used before the confirm (rule ai-layer 5).
6. In the preview, a click on a control with a confirmed link shows the target screen.
7. The links call writes one `ai_calls` row with `step = 'links'`. Tests and CI use the `fake` provider and need no key.

## Approach

Six PRs. Each one can be merged alone. The order is A to F.

| PR                                                                     | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Flow core                                                          | `packages/db`: table `flow_links` and a migration. `packages/manifest`: `flowLinkSchema`, `clickableNodes(tree)` (the controls of a tree with their pointers and labels), `linkIsValid(tree, link)`. `packages/events`: step `links`, event `links.proposed`. Glossary: Link, Flow map. Decision records                                                                                                                                                                                                                                                 |
| B · Upload of a flow (done 2026-12-07, PR `feat/upload-flow`)          | `POST /api/projects` takes 1 to 5 files in the field `screenshot`, in order, and answers `{ projectId, screens: [{ screenId, position }] }`. One transaction writes all rows, so the screens of a flow expire together. `evals/src/api-client.ts` follows the new answer. Tests for 1, 5 and 6 files, a bad file in the middle (nothing is saved), and order                                                                                                                                                                                             |
| C · Links API (done 2026-12-07, PR `feat/links-api`)                   | Prompts `links`, `links-request` and `links-repair` (the call has up to 2 repairs, like Edit). The model names screens by number; the server maps them to ids. The setting `AI_MODEL_LINKS` picks the model. `POST /api/projects/:id/links` streams `step.started`, `links.proposed`, `usage`, `done`. It gets, for each screen, the heading text and the controls from `clickableNodes`, and no image. `PUT /api/projects/:id/links` saves the confirmed links after the server checks each one. Fake script. Tests with Postgres and the fake provider |
| D · Flow state and Analyze (done 2026-12-07, PR `feat/flow-state-web`) | `apps/web`: `useFlow` replaces `useAnalysis`: a list of screens, each with its own phase, progress, tree and ids. The staging list (order, remove, **Start**). Analyze one screen after another. The screen strip and the review for each screen. The end-to-end tests of upload and review follow                                                                                                                                                                                                                                                       |
| E · Build for each screen (done 2026-12-07, PR `feat/build-flow`)      | `apps/web`: **Build** runs Map for each approved screen in order. `BuiltScreen` (preview, selection, chat edits, Undo) works for the screen that the strip shows. The end-to-end tests of build and edit follow                                                                                                                                                                                                                                                                                                                                          |
| F · Flow map and links                                                 | `apps/web`: the flow map, the call for proposals, change, remove and **Confirm links**. A navigation mode in the preview: a click on a control with a confirmed link tells the page, and the page shows the target screen. End-to-end tests with axe in light and dark mode                                                                                                                                                                                                                                                                              |

**Where a link lives.** Not in the component tree. A link is a row: the project, the screen it starts from, the pointer of the control (for example `/children/1/slots/actions/0`), and the target screen. Reasons: `Button` has no link prop, and the DS says to use a link, not a button, to go to another page (`Button.mdx`). Spec 000 says the same tree is rendered and exported. A link is a fact about the flow, not about one screen. Export of a flow (spec 003) reads the links. The record is `flow-links-live-outside-the-tree`.

**The pointer can go out of date.** A chat edit can move a control (an `add` before it shifts its index). `linkIsValid(tree, link)` checks that the pointer still points at a `Button`. The web app checks each link against the tree on show. A link that fails the check is ignored in the preview, and the map shows it as "The control moved. Choose it again." The server does not change links when a tree is saved, so nothing is lost without the person seeing it.

**What the model gets for links.** Text only, one call for the whole flow. For each screen: its position, its first heading, and the list of controls (pointer, kind, text). It answers JSON text: a list of `{ from, pointer, to, reason }` with at most one link for each control. The server drops a link when the screen does not exist, the pointer is not in `clickableNodes`, or the target is the same screen (the DS has no anchor control yet, so a link to the same screen is always dropped). A dropped link is counted, and the page says how many. One call is 1 request on the free tier, plus up to 2 repairs, so the cost is small next to Map.

**The order of work.** Analyze and Map run one screen after another, not in parallel. The free tier allows about 15 requests a minute, and Map can use up to 14 requests for one screen (found by reading `map.service.ts` and `google-provider.ts`; not measured). Five screens can take several minutes. The page shows each screen's state, so the wait is visible. Parallel runs are a later change, with a paid key.

**The page.** Normal flow, in this order: staging list, review with a screen strip, **Build**, built screens with the strip, flow map. The design uses the `frontend-design` skill in the first UI PR (D). The strip is a `nav` of buttons (the DS has no tabs): each button shows the screen number and its state in words. The map is a list in reading order, one line for each link, with a `select` for the target and a **Remove** button. A line drawing with arrows is not needed, and a list works with a keyboard and a screen reader. The map also shows a failed screen as a failed node with **Try again**.

| Need               | Choice                                                                | Why                                                                                           |
| ------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Order of screens   | The person sets it before **Start**; the upload order is the position | No endpoint to reorder or add a screen to a project that exists                               |
| Links storage      | Table `flow_links` with the pointer and the target                    | The tree stays as the model and the renderer know it; export reads the table                  |
| Who proposes       | The model, one text-only call (question 1, owner's choice)            | Useful, and cheap. A rule would link each primary action to the next screen and miss the rest |
| Model              | `AI_MODEL_LINKS`, default the Map model                               | A small text step, like Edit                                                                  |
| Preview navigation | A new `transpose:preview-activate` message with the node path         | The frame already finds the nearest marked node for selection; the same path is reused        |
| Parallelism        | None: one screen after another                                        | The free-tier request limit                                                                   |

New events: `step.started` accepts `links`; `links.proposed` has a list of links and a count of dropped ones. The glossary gets Link and Flow map. `MAX_UPLOAD_BYTES` is the same in `apps/web/src/lib/api.ts` and `apps/api/src/projects/image-type.ts`. PR B keeps them in step.

## UI plan for part D

Made with the `frontend-design` skill. Part D adds no new look: the page keeps the tokens and the components of Acme DS, because a flow tool should look like the screens it rebuilds. The design choices are about structure.

- **Staging list.** One column, as the upload page was. The person chooses files; each file is a row with its number, its name and three icon buttons (move up, move down, remove). **Start** is the one primary button. The list is a plain ordered list, so it reads well with a screen reader and at 320 px. No thumbnails: the DS `Image` fills its column, and a name is enough to tell files apart.
- **Choosing is not starting.** Nothing is sent before **Start**, also for one file. This costs one click for a single screen and gives one rule for every flow.
- **Strip.** A `nav` with one button for each screen: "Screen 2" and its state in words (Waiting, Reading, Ready to review, Saving, Approved, Failed, Stopped). The current screen has `aria-current` and the `secondary` look. State is text, never color alone. A failed screen is visible in the strip, so a problem is never behind another tab. The strip shows only when the flow has 2 or more screens.
- **Review.** The screen beside its screenshot, as today. Every screen stays mounted and the others are hidden, so Build and the preview of a screen stay when the person opens another one.
- **Left for later parts.** The map (part F) and Build for all screens (part E).

## UI plan for part E

Part E adds no new component. It lifts Build out of the screen pane into the flow, and it changes words and states.

- **One Build button, with a count.** For a flow of 1 screen it says **Build screen**, as before. For 2 or more it says **Build 2 approved screens** (or **Build 1 approved screen**). The count is what the click will do, so the person is never surprised by a screen that is left out. A screen that is not approved is not built; when it is approved later, the button shows again with the new count.
- **One at a time.** Build queues the approved screens in the order of the flow. A screen that waits says "This screen is built after the one before it." with **Cancel**. **Try again** and **Build again** act on one screen.
- **Strip.** After approval the strip shows the build state in words: Approved, Waiting to build, Building…, Built, Build failed, Build stopped. A failure shows in the danger tone and in words, so it is never behind another tab.
- **Warning before leaving.** It covers a Build that waits or runs, as before part D.

## Proof

- **Unit (`packages/manifest`):** `clickableNodes` lists each `Button` with its pointer and text, also inside slots, and skips other components; `linkIsValid` is true for a control that is still there, false after the control is removed or moved, false for a pointer that does not exist; `flowLinkSchema` refuses a missing field.
- **API integration (Postgres, fake provider):** upload of 1, 2 and 5 files gives that many screens with positions 0 to n; 6 files give 400; a file that is not an image in the middle gives 400 and no row and no file is left; the screens of one upload have the same `expires_at`. Links: a run streams `step.started`, `links.proposed`, `usage`, `done`; a link to a pointer that is not a control is dropped and counted; a link to an unknown screen is dropped; a client disconnect writes `cancelled`; `PUT` saves valid links and refuses an invalid one with the reason; links of a project are deleted with its screens.
- **Web (unit):** `useFlow` runs Analyze for screen 1, then screen 2; a failure of screen 1 does not stop screen 2; **Try again** runs the failed screen alone; **Start over** clears the list.
- **E2E (Playwright, fake provider):** pick 3 files, move one, remove one, **Start**; see the strip with 2 screens; approve both; **Build**; see both previews; ask for links, change one target, **Confirm links**; a click on the linked control in the preview shows the other screen; a failed screen shows **Try again**; nothing is saved before **Confirm links**; axe passes on the staging list, the strip, the map and the preview, light and dark mode.
- **Manual (Gemini):** a flow of 3 screens of ours (the dataset has `login`, `signup-card` and `settings-switches`, which can be ordered as a flow). The PR notes the time of each step, the requests, the links proposed, and how many the person had to change. It is not a quality number. The run needs the web part, so it is reported in the PR of part F.
- **Evals:** none for links in this plan (the 20 screens stay single screens). The exception below says when this ends.

## Rules touched

- **ai-layer 5.** Links are proposals. They are saved and used only after **Confirm links**.
- **ai-layer 6.** The links call has an `ai_calls` row.
- **ai-layer 8 and 10.** The links call sends no image. The prompt forbids a target that is not a screen of the flow, and forbids new text.
- **ai-layer 9 (a change to a prompt needs eval results).** Exception: the prompts `links`, `links-request` and `links-repair` ship with no eval. Reason: the eval dataset is single screens, and a set of flows with known links is a new dataset. The same flow dataset serves the missing-states eval of spec 002. **End date: when plan 009 (spec 002) adds the flow dataset, and not later than 2026-12-31.** Until then the PR reports the manual run.
- **design-system quality floor.** Applies to the staging list, the strip, the map and the confirm button (44 px targets, visible focus, contrast in both modes, 320 px).
- **code-organisation.** `clickableNodes` and `linkIsValid` go in `packages/manifest`. The table goes in `packages/db`. `apps/web` may import `manifest`.

## Decisions

- New: **`flow-links-live-outside-the-tree`**. A link is a row of `flow_links`, not a prop of a component. Alternatives rejected: an `href` prop on `Button` (the DS says a button does not navigate, and a model could write a wrong target into the tree), a new `Link` component (the model would have to place it, and the screen would change when the person only wants to connect screens).
- New: **`flow-runs-one-screen-at-a-time`**. Analyze and Map run for one screen after another. Alternative rejected: all screens at once (the free tier request limit would fail most of them). Review when a paid key exists.
- New: **`links-are-proposed-by-the-model`**. One text-only call after Map proposes links. Alternative rejected: a rule from Analyze (a `primary` element leads to the next screen): it misses secondary links and links back.

## Question ledger

| #   | Question                                                                                                                                                   | Status                                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | Who proposes links: the model (one text-only call) or a rule? The plan recommends the model.                                                               | Closed 2026-12-07: the model                          |
| 2   | **Build**: one click for all approved screens, or a click for each screen? The plan recommends one click, one screen after another.                        | Closed 2026-12-07: one click for all approved screens |
| 3   | Review: one screen at a time with a strip, or all screens in one page? The plan recommends the strip.                                                      | Closed 2026-12-07: one screen at a time with a strip  |
| 4   | How does the map show a failed screen? The plan decides: as a failed node with **Try again**, never hidden. The owner can change this at the first review. | Closed                                                |
