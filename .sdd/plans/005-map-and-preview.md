# 005 · Map to the design system and preview

- **Spec:** 000-mvp, F6 (Map with tools), F3 (renderer in the web app), F11 (tracing); week 3 of section 12, without chat edits (plan 006)
- **Size:** Normal
- **Status:** Done 2026-12-05 (PRs #20, #22, #23 and this one). Agreed 2026-12-01, after the owner's answers to questions 1 to 4

## Behaviour

When this work is done:

1. After the person approves a plan, a **Build screen** button appears. Nothing is built before this click (spec section 8).
2. **Build screen** starts Map. The page shows what the model does ("Looking up Panel…") and has **Cancel**. An error shows a message and **Try again**, never a blank screen.
3. The preview builds on the page while the model writes. The person sees only parts that are valid, so the preview never shows a half-written node. When the model is done, the final tree replaces the preview.
4. The result is a **component tree** (decision `component-tree-format`), valid against the real manifest. The preview shows it in Acme DS, beside the original screenshot.
5. If the tree is invalid, Map sends the zod errors back to the model, at most 2 times (rule ai-layer 3). If it is still invalid, the page shows the tree with **placeholders** where nodes are wrong, a badge with the number of placeholders, and `fallback` is `true` in `ai_calls`.
6. The preview uses only text from the plan and the allowed icons. It never contains invented prices, names or facts (rule ai-layer 10).
7. The saved tree is kept with the screen. Every Map call writes one `ai_calls` row with `step = 'map'` and the number of tool calls.
8. Tests and CI use the `fake` provider and need no key.

## Approach

Four PRs. Each one can be deployed alone. The owner chose tools and a partial stream (questions 2 and 3), which makes this week larger than the others. Risk: the Gemini spike in PR B can change PR C.

| PR                                                                  | Content                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Map foundations (done 2026-12-01, PR `feat/map-foundations`)    | `packages/manifest`: `searchComponents(manifest, query)` and `getComponent(manifest, name)`, pure functions. `packages/ai`: prompts `map`, `map-request`, `map-repair`; `AI_MODEL_MAP`. `packages/events`: step `map`, events `tool.called`, `map.partial`, `map.done`. `packages/db`: migration for `screens.component_tree` and `ai_calls.tool_calls`. Glossary |
| B · Tool calling in AI (done 2026-12-01, PR `feat/ai-tool-calling`) | `packages/ai`: tools in `StructuredRequest`; a stream of items instead of bare partials; Google provider and fake provider support tools; `runStructured` counts tool calls; trace has `toolCalls`. Spike: does Gemini accept tools together with our output format? Decision after the spike                                                                     |
| C · Map endpoint (done 2026-12-05, PR `feat/map-endpoint`)          | `POST /projects/:id/screens/:id/map` → SSE. Needs an approved plan (409 if not). Runs the model with the two tools, prunes partial trees to valid ones, repairs up to 2 times, marks `fallback`, saves the tree. A fake Map script for tests                                                                                                                      |
| D · Web (done 2026-12-05, PR `feat/web-map-preview`)                | **Build screen** button, Map stream, `/preview` route and frame, width switch, placeholder badge, end-to-end tests with axe in light and dark mode                                                                                                                                                                                                                |

**What the model gets.** The approved semantic tree (JSON) and a short index of the DS in the system prompt: one line per component (name, level, description), about 20 lines. It does not get the screenshot, so Map can be tested alone (decision `two-step-pipeline`). It has two tools:

- `searchComponents(query)` returns up to 5 components (name, level, description) that match the words. Matching is by words in the name, description and docs. Embeddings come with RAG in week 5.
- `getComponentDocs(name)` returns the full entry from the manifest: props with allowed values, slots, children rule, docs text. For `Icon` it lists the icons; for `Stack` the spacing steps.

The prompt says: call `getComponentDocs` before you use a component; use only components, props, icons and spacing steps that the tools return; use text from the tree; leave a prop out when unsure; answer with the JSON tree only. The step limit is 12 model steps.

**What the model writes.** The final answer is JSON text: one component tree. We parse and validate it ourselves with `validateTree` (errors with JSON paths for the repair prompt), so the provider does not need our recursive schema (`packages/manifest/src/schema.ts:34-56`). This also avoids the limit that some Gemini models do not combine tools with a response schema. The spike in PR B confirms it. If the spike shows a problem, PR B changes and the decision below records why.

**Partial trees.** The model writes JSON text; the AI layer parses the growing text into partial objects (`parsePartialJson` of the AI SDK, checked in the spike). A partial tree is unsafe to show: the last node may be half written, and a text prop may be cut. The API shows only safe prefixes. `pruneToComplete(partial)` cuts the last item of every `children` and `slots` array that is still being written (the item stays when it is valid alone), then runs `validateTree`. If the result is valid and different from the last one sent, the API sends `map.partial` with it. At most one `map.partial` every 150 ms. `map.done` carries the final tree and replaces the preview, like `screen.done` does (`packages/events/src/events.ts:9-14`).

**Repair.** The same loop as Analyze (`apps/api/src/projects/analyze.service.ts:169-201`): the previous answer and the error lines go into `map-repair`. A repair runs without tools and without partial events. Its prompt has the plan, the whole previous tree (up to 20 000 characters, not the 4 000 of Analyze, because Map has no screenshot to rebuild a cut tree from) and the errors. After 2 failed repairs, Map keeps the last tree. The renderer shows a placeholder for each bad node (`packages/renderer/src/TreeRenderer.tsx:41-46`), so the person still sees the rest of the screen. Map marks `fallback` on the last call row.

**Preview.** A generated screen can use page templates (`Centered`, `Split`). They render a `main` landmark and fill the screen height (`packages/ds/src/templates/Centered/Centered.tsx:18`), so they cannot sit inside the web page as a normal block. The preview runs in an `iframe` at the route `/preview` of the web app. The page sends each tree to the frame with `postMessage`. The frame checks the origin, renders the tree with `TreeRenderer` inside `AcmeProvider`, and answers `ready` first. The person switches the frame width: phone (390 px), tablet (768 px), desktop (full width).

| Need                    | Choice                                            | Why                                                       |
| ----------------------- | ------------------------------------------------- | --------------------------------------------------------- |
| Tree check              | `validateTree` (exists)                           | Errors have JSON paths, already used by the renderer      |
| Preview                 | `@transpose/renderer` in `apps/web`               | Rule: `web` may import `renderer`; no new dependency      |
| Tool loop               | AI SDK `streamText` with `tools` and `stopWhen`   | The SDK runs the loop; we keep our own `AiProvider` shell |
| Model for Map           | `AI_MODEL_MAP`, default the same as Analyze       | Can change after the evals (week 4)                       |
| Fake provider for tests | Script by `request.step`; the fake runs the tools | The fake model must answer Analyze and Map differently    |

New events: `step.started` accepts `map`; `tool.called` has the tool name and a short input text; `map.partial` and `map.done` carry the screen id and the tree; `map.done` also has `fallback`. The spec event list is updated in PR A. The glossary gets: Map, Build, Fallback, Preview, Tool.

### UI plan for PR D (frontend-design, 2026-12-05)

The panel uses Acme DS only. One memorable thing: the result grows in a frame beside the original screenshot, so the person compares the two as the model works. Everything around it is quiet.

```
┌ screenshot ┐  ┌ Screen in Acme DS ───────────────────────┐
│            │  │ Looking up FormField…            [Cancel] │
│            │  │ Preview   Phone  Tablet  Desktop         │
│            │  │ ┌ frame, real width, scaled to fit ────┐ │
└────────────┘  │ └──────────────────────────────────────┘ │
                └──────────────────────────────────────────┘
```

- **Copy:** one status line, plain verbs: "Looking up Panel…", "Building the screen…", "Checking the answer again.", "Done. This is your screen in Acme DS." Actions keep their names: **Build screen**, **Cancel**, **Try again**, **Build again**.
- **Failure:** "Stopped. Nothing was saved." or the server message, with **Try again** and no preview. A build with placeholders shows a red badge with their number and the line "Some parts do not match the design system. They show as placeholders."
- **One primary button:** **Build screen**. The width buttons use `secondary` (active) and `ghost`.
- **Alignment:** left aligned; the frame is centered in its column.
- **Review against the brief:** the first draft had a before-and-after slider. Removed: two columns already compare both, and a slider cannot show a real screen width.

## Proof

- **Unit:** `searchComponents` finds `FormField` for "form field" and `Button` for "submit"; `getComponent` returns props and docs, and an error text for an unknown name; `pruneToComplete` on a stream of growing partials gives only valid trees and never a cut string in a `children` item; the three prompts render; the repair loop stops after 2; `fallback` is marked only when the last tree is invalid; the fake provider runs tool calls and `runStructured` counts them.
- **AI layer (mock of the SDK):** the Google provider passes tools and yields tool-call items and partials; a retry still happens only before the first item.
- **API integration (Postgres, fake provider):** map without an approved plan gives 409; a valid fake run streams `step.started`, `screen.started`, `tool.called`, `map.partial`, `map.done`, `usage`, `done` in order and saves the tree; a fake model that is always wrong gives the last tree with `fallback = true` and 3 `ai_calls` rows (1 call and 2 repairs); a client disconnect writes `cancelled`; a timeout gives a retryable error.
- **E2E (Playwright, fake provider):** upload, approve, **Build screen**; the frame shows the sign-in heading from the fake tree; Cancel and Try again work; the width switch changes the frame; axe passes on the page and inside the frame, light and dark; no sideways scroll at 320 px.
- **Manual (Gemini):** our sign-in screenshot through all steps. The PR notes the tool calls, the number of repairs and whether the tree was valid. It is not a quality number (evals are week 4).

## Rules touched

- ai-layer 1–8 and 10: all apply. Rule 3: Map shows placeholders and sets `fallback`. Rule 6: `ai_calls` gets `tool_calls`. Rule 9 (evals on prompt change) starts in week 4.
- design-system quality floor: applies to the preview page and to each generated screen. The DS components already meet it; the frame is responsive.
- code-organisation: `apps/web` imports `renderer` and `manifest`, both allowed (`.sdd/rules/code-organisation.md:17`).

## Decisions

- New: **`map-looks-up-components-with-tools`**: Map gets an index of the DS and two tools. The full manifest in the prompt stays as variant A of the manifest-vs-RAG eval in week 5. Alternative rejected for now: the full manifest in the prompt (simpler, but the spec wants tools and the eval needs both variants).
- New: **`map-streams-valid-partial-trees`**: the API sends only partial trees that pass `validateTree` after pruning. Alternative rejected: send raw partial trees (the preview would show half-written nodes).
- New: **`map-validates-after-the-model`**: the model writes JSON text; we validate. Written after the spike in PR B.
- New: **`preview-in-iframe`**: the preview runs in a frame. Alternative rejected: render in the page with templates turned into blocks (no true width, nested landmarks).

## Not in this plan

- Chat edits with Apply and Discard (F8): plan 006, right after this plan, before evals.
- Missing states, multi-screen flows, export (week 5). Evals (week 4).
- The Claude provider (week 4).

## Question ledger

| #   | Question                                                                                                                                         | Answer                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The spec puts chat edits (F8) in week 3. Map and preview are already a full week. Move chat edits to their own plan 006, after Map?              | Yes: plan 006 after this plan (owner, 2026-12-01)                                                                                                                                      |
| 2   | The spec says Map uses tools. The manifest fits in the prompt (about 9 000 tokens). Start with the full manifest and no tools, or add tools now? | Tools now (owner, 2026-12-01; the recommendation was no tools). Consequence: PR B adds tool calling to the AI layer, and the manifest-vs-RAG eval keeps the full manifest as variant A |
| 3   | Analyze streams element by element. Should Map stream too (a half-built preview), or show a spinner and then the whole screen?                   | Stream (owner, 2026-12-01; the recommendation was a spinner). Consequence: partial trees are pruned and validated before they are sent                                                 |
| 4   | The preview: an `iframe` route with `postMessage`, or the tree rendered in the page with templates turned into plain blocks?                     | `iframe` with `postMessage` (owner, 2026-12-01)                                                                                                                                        |

No open questions.
