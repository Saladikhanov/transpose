# Spec 001 · Flows

- **Status:** Draft, 2026-12-07
- **Part of:** [000-mvp](000-mvp.md), week 5. Features: step 5 of the core flow (flow map). The other parts of week 5 are separate specs: 002 missing states with RAG, 003 export. This spec does not need them.

## Problem

The product promise is to rebuild a **flow**. Today it rebuilds one screen.

How I know (code read on 2026-12-07):

- The upload form takes one file (`upload-view.tsx` has no `multiple`). The API route `POST /api/projects` takes one file (`files: 1` in the upload limits).
- The database already holds a flow: `projects` has many `screens`, each with a `position`. Nothing uses a second screen.
- The glossary defines a flow as 1 to 5 screenshots. The spec (step 1 and step 5) asks for a flow map, "screen 1 → Book → screen 2". No code makes it.

The effect for a person: they have 3 screenshots of a booking flow. They must upload them one at a time, as 3 projects. The tool cannot show how the screens connect. Without the connection there is no flow, and spec 002 (missing states of a flow) has nothing to work on.

## Expected outcome

A person uploads 1 to 5 screenshots in one go, in order. They then:

1. See each screen in the order of upload, and can change the order or remove a screen before Analyze.
2. Review the plan of each screen, and approve it. Map runs for each approved screen.
3. See a **flow map**: the screens as nodes in order, with a link from a control on one screen to the next screen. The person can choose the target of each link, or remove it.
4. Open any screen from the map to see its preview, and use chat edits on it, as today.
5. Cancel, retry and see an error for each screen alone. One failed screen does not stop the others.

A flow of 1 screen works as it does today.

## Scope

- Upload of 1 to 5 files (PNG, JPEG, WebP, 5 MB each, as today) in one project.
- Order of screens: set by the upload order, changed by the person before Analyze.
- Analyze and Map for each screen of the project, one screen after another. Each screen shows its own progress, error and retry.
- A flow map in the web app. A **link** is a pair: a control (a node of the component tree) and a target screen. The model **proposes** links, and the person confirms, changes or removes each one. Nothing is saved before the person confirms (spec section 8).
- Navigation in the preview: a click on a linked control in the preview shows the target screen.
- The results file of the evals keeps working for 1 screen (the 20 screens of the dataset stay single screens).
- Events and API routes: the shape of a flow is decided in the plan, not here.

## Out of scope

- Missing states (spec 002). The flow map shows only the screens that the person uploaded.
- Export of a flow (spec 003). Export of one screen at a time is not part of this spec either.
- Branching flows (one control with two targets by a condition) and loops back to a screen: a link has one target. A link back to an earlier screen is allowed, as a plain link.
- More than 5 screens. Real load, auth, a way to open an old project after a reload (the same limit as chat edits: the browser keeps the state).
- A way to draw the map by hand with free placement. The map is a list or a simple row of nodes.
- Evals of the link proposals. The plan decides whether a small check is worth it.

## Open questions

| #   | Question                                                                                                                                                                                                               | Closes in |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 1   | Who proposes links: the model (a new step after Map, with its own prompt and cost), or a rule from Analyze (a `primary action` leads to the next screen in order)? The first is more useful. The second costs nothing. | Plan      |
| 2   | Does Map run for all screens after one **Build**, or does the person build each screen? One click is simpler for the person. It uses more of the free-tier request limit.                                              | Plan      |
| 3   | Does the plan review show all screens at once, or one at a time? This changes the page layout, so the plan must use the `frontend-design` skill.                                                                       | Plan      |
| 4   | How does the flow map show a screen that failed Analyze or Map? It must not hide the failure.                                                                                                                          | Plan      |

Decided by the owner on 2026-12-07 for all three specs of week 5: three separate specs; RAG embeddings on the free Gemini tier; the assistant writes the guideline texts for spec 002 and the owner reviews them. These do not change this spec.
