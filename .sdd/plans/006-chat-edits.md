# 006 · Chat edits for one element

- **Spec:** 000-mvp, F8 (chat edits), first increment; F11 (tracing)
- **Size:** Normal
- **Status:** Done 2026-12-05 (PRs #25 to #28 and this one). Agreed 2026-12-05, after the owner's answers to questions 1 to 3

## Behaviour

When this work is done:

1. In the built screen, the person selects **one element** (a click on it in the preview, or a row in an outline of the tree), writes one instruction ("make this button secondary", "add a phone field under this one"), and asks for a change.
2. The model answers with a **patch**: a short list of changes to the component tree, and a one-line summary. The page shows a **diff card**: each change as "before → after" in plain words. Nothing changes in the screen yet.
3. **Apply** changes the screen: the preview updates, and the new tree is saved. **Discard** closes the card and changes nothing. This is rule ai-layer 5.
4. Every applied change can be undone, one step at a time, with **Undo**.
5. A patch changes only the selected element and what is inside it, or adds a new element next to it (so "add a phone field under this one" works). A patch that touches anything else is refused.
6. If the model answers with a patch that is not valid after 2 repairs, the page shows an error with **Try again**. The screen does not change (there is no half-patch to show, so `fallback` stays false).
7. Every edit call writes one `ai_calls` row with `step = 'edit'`. Tests and CI use the `fake` provider and need no key.

## Approach

Four PRs. Each one can be deployed alone.

| PR                                                                | Content                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Patch core (done 2026-12-05, PR `feat/chat-edit-foundations`) | `packages/manifest`: `patchSchema`, `applyPatch`, `describePatch`, `outlineOf` (pure functions, no dependency). `packages/events`: step `edit`, event `patch.proposed`. `packages/ai`: prompts `edit`, `edit-request`, `edit-repair`. Glossary, decisions                           |
| B · Edit endpoints (done 2026-12-05, PR `feat/edit-endpoints`)    | `POST /projects/:id/screens/:id/edit` → SSE: loads the saved tree, calls the model (with the Map tools), checks the patch, repairs up to 2 times, sends `patch.proposed`. `PUT /projects/:id/screens/:id/component-tree`: saves a tree after the server checks it. Fake edit script |
| C · Selection (done 2026-12-05, PR `feat/edit-selection`)         | `packages/renderer`: `selectable` mode that marks each node. `apps/web`: the frame reports a click, draws an outline around the selected node, and the outline list is the keyboard way to select. End-to-end tests                                                                 |
| D · Edit panel (done 2026-12-05, PR `feat/edit-panel`)            | Instruction form, diff card with **Apply** and **Discard**, **Undo**, end-to-end tests with axe in light and dark mode                                                                                                                                                              |

**The patch format.** A patch is a list of operations in the style of JSON Patch (RFC 6902), on the component tree. Only `add`, `remove` and `replace` are allowed. There is no `move`, `copy` or `test`, so a patch cannot reach outside its target by copying. A path is a JSON Pointer: `/children/2/props/variant`. Our own small code applies the patch (about 80 lines with tests), because a library has features that we forbid and the format is part of the product (decision `json-patch-subset`). `applyPatch` works on a copy and never changes its input. After a patch, `validateTree` must accept the new tree.

**The selected element.** Two ways, one result: a path such as `/children/0/children/2`.

- **A click in the preview** (the owner's choice, question 2). DS components cannot carry a mark: `Button`, `Input` and `FileInput` pass native props on, so a `data-` attribute would reach the page, but `Stack`, `Inline` and `Panel` pass nothing on. So the renderer gets a `selectable` mode. In this mode, it puts each node inside a `span` with `display: contents` and the node path in `data-node-path`. The span has no box, so the layout does not change. The frame finds the nearest marked span of the click and sends its path to the page with `postMessage`. The frame draws an outline around the selected node (the box of its first and last element). The mode is on only while the person edits; a normal preview, the tests of the renderer and the export do not have the spans.
- **An outline list** next to the preview: the nodes with their paths, for example `Stack › FormField › Input`, and the text of a node when it has one. Each row is a button, and the selected row has `aria-pressed`. A click in a frame cannot be used with a keyboard, so the list is the accessible way to select, and it works with a screen reader.

**What the model gets.** The whole component tree, the path of the selected node, that node alone, and the instruction. It has the same two tools as Map (`searchComponents`, `getComponentDocs`) so it can check props before it writes them. It answers with JSON text: `{ "summary": "…", "patch": [ … ] }`. It uses the same path as Map: we parse and validate (decision `map-validates-after-the-model`).

**The checks.** In this order: the answer is JSON; it matches `patchSchema`; every path is the selected node or inside it, or an `add` next to it in the same list; `applyPatch` works; `validateTree` accepts the result. A failure goes back to the model as lines with a reason, at most 2 times (rule ai-layer 3). The instruction may contain text that the person wants on the screen. Text that is not in the instruction and not in the tree is invented content (rule ai-layer 10), and the prompt forbids it.

**Apply and Undo.** The browser keeps a stack of trees in memory. Apply puts the new tree on the stack and sends it to `PUT …/component-tree`. The server checks it with `validateTree` and saves it. Undo takes the last tree off the stack and saves the one before.

The owner asked about `localStorage` for undo (question 3). It does not help yet: after a reload the page has no screenshot, no screen id and no tree to attach the stack to, because there is no endpoint that loads a project (the whole page state is lost on reload today). A stack in `localStorage` would hold changes that belong to nothing. Undo that survives a reload comes with a way to restore a project (a later plan), and then the stack can move to `localStorage` or to the database.

| Need        | Choice                                    | Why                                                                                         |
| ----------- | ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| Patch code  | Our own `applyPatch` for three operations | No new dependency (rule code-organisation 6); forbids `move`, `copy`, `test`                |
| Selection   | `selectable` mode of `TreeRenderer`       | DS components take no mark from outside; a `display: contents` span adds none to the layout |
| Model tools | `mapTools(manifest)` (exists)             | The model checks props before it writes them                                                |
| Model       | `AI_MODEL_EDIT`, default the Map model    | A small text step; can change after the evals                                               |
| Fake model  | Script by `request.step`                  | Edit gets a canned patch for the canned screen                                              |

New events: `step.started` accepts `edit`; `patch.proposed` has the screen id, the summary and the patch. The spec event list already names `patch.proposed`. The frame sends `transpose:preview-select` with a node path. The glossary gets: Outline, Diff card, Undo, Selected element.

## Proof

- **Unit (`packages/manifest`):** `applyPatch` for `add` (also at the end of a list with `-`), `remove` and `replace`; JSON Pointer escapes (`~0`, `~1`); a path that does not exist; an index out of range; a patch that would make the tree invalid; the input is never changed; `move`, `copy` and `test` are refused by the schema; `describePatch` gives one plain line for each operation; `outlineOf` lists every node with its path and depth.
- **API integration (Postgres, fake provider):** edit without a built tree gives 409; a valid fake run streams `step.started`, `patch.proposed`, `usage`, `done`; a patch outside the selected node is repaired, then refused after 2 repairs with a retryable error and no change in the saved tree; a client disconnect writes `cancelled`; `PUT …/component-tree` saves a valid tree and refuses an invalid one with the error paths.
- **Renderer (unit and Storybook):** with `selectable`, each node is marked with its path, and the layout is the same as without it; without `selectable`, no mark exists.
- **E2E (Playwright, fake provider):** build, click a node in the frame (and select the same node from the outline with the keyboard), ask, see the diff card, **Discard** changes nothing; ask again, **Apply** changes the frame, **Undo** puts it back; nothing changes before the click; axe passes on the card, light and dark mode.
- **Manual (Gemini):** three instructions on our sign-in screen ("make the button secondary", "add a phone field under the email field", "remove the checkbox"). The PR notes the patch, the repairs and whether the result was valid. Not a quality number.

## Rules touched

- ai-layer 1–8 and 10 apply. Rule 5: nothing the model proposes is applied without a click. Rule 3: after 2 failed repairs the person gets an error and the screen stays as it is.
- design-system quality floor: applies to the outline, the form and the diff card (44 px targets, visible focus, contrast in both modes, 320 px).
- code-organisation: patch functions go in `packages/manifest`, next to `validateTree`. `apps/web` may import `manifest`.

## Decisions

- New: **`json-patch-subset`**: patches use RFC 6902 paths with `add`, `remove` and `replace` only, applied by our own code. Alternative rejected: a library (`fast-json-patch`): more features than we allow, and one more dependency.
- New: **`edit-patches-stay-in-the-selected-node`**: every path of a patch must be the selected node or inside it, or an `add` that puts a new element next to it. Alternative rejected: let the model change any part of the screen (that is increment 2 of F8, with its own risks).
- New: **`undo-in-the-browser`**: the browser keeps the undo stack in memory, and the server saves the current tree. Alternatives rejected: a version table in the database (more work for a feature that needs no sharing yet) and `localStorage` (nothing to attach it to after a reload, see above).
- New: **`preview-selection-with-wrapper-nodes`**: in `selectable` mode the renderer wraps each node in a `display: contents` span with its path. Alternative rejected: a DS prop or a `data-` attribute on each component (layout components pass no attributes on, and a model could write one).

## Known limits (from the review of PR B)

- A tree that Map ended with `fallback` has problems, and the server refuses to save an invalid tree. So after an edit, Undo back to that first tree gets a 400 from the save endpoint. In PR D, Undo then does not happen: the screen on show stays the tree that the server saved, and the page says why. This keeps the page and the server on one tree.
- There is no sign-in and no rate limit. A screen id is the only gate, as for the other endpoints. Edit is the most expensive endpoint, so a limit comes with the deploy in week 6.
- The summary comes from the model and can describe the patch wrongly. The diff card in PR D shows the lines of `describePatch`, and the summary only as a title.

## Not in this plan

- Free instructions for the whole screen, and chat history (F8, increment 2): a later plan, after the evals.
- Missing states, flows, export (week 5). Evals (week 4).

## Question ledger

| #   | Question                                                                                                                                                                       | Answer                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The spec builds chat edits in two increments. Plan 006 covers only the first (select one element, one instruction, one patch). Do the second increment later, after the evals? | Yes: the second increment is a later plan, after the evals (owner, 2026-12-05)                                                                                                                                                                                                    |
| 2   | How does the person select an element: from an outline list next to the preview, or by a click in the preview?                                                                 | A click in the preview (owner, 2026-12-05; the recommendation was the outline). Consequence: a `selectable` mode in the renderer and a frame that reports clicks (PR C). The outline list stays as the keyboard way to select                                                     |
| 3   | Where does undo live: a stack in the browser, with the server saving the current tree, or a version table in the database?                                                     | The owner wrote "localStorage?". Not done yet, and why: nothing is restored after a reload (no project endpoint), so a stored stack has nothing to attach to. The stack is in memory now, and moves to `localStorage` or the database with a project restore (owner can overrule) |

No open questions.
