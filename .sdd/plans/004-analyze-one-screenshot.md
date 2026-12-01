# 004 · AI layer, API and Analyze for one screenshot

- **Spec:** 000-mvp, F4 (Analyze), F5 (plan review), F11 (tracing, table only); week 2 of section 12
- **Size:** Normal
- **Status:** Done 2026-12-01 (PRs A to D: #13, #14, #15, #16 and #17)

## Behaviour

When this work is done:

1. `docker compose up -d db` starts Postgres 17 with pgvector. `pnpm dev` starts the API (`apps/api`, port 4000) and the web app (`apps/web`, port 3000).
2. On `localhost:3000`, a person uploads one screenshot (PNG, JPEG or WebP, up to 5 MB). The page shows the screenshot and streams the **semantic tree** as the model reads it: regions, then elements, one by one.
3. **Cancel** stops the stream and the model call. **Retry** starts again. An error shows a message and Retry, never a blank screen.
4. **Plan review**: the person renames an element, changes its kind, deletes it, adds one, or moves it up or down. **Approve plan** saves the reviewed tree. Nothing goes to Map before this click (Map is week 3).
5. Every AI call writes one row to `ai_calls`: step, provider, model, prompt name and version, input and output tokens, cost, latency, time to first token, status (`ok`, `error`, `timeout`, `cancelled`), repairs, retries, and `fallback` (true when the output fell back to placeholders after repairs, rule ai-layer 3 and 6).
6. Tests and CI use the `fake` provider and need no key. Local development uses `google` (Gemini, key in `GEMINI_API_KEY`). `anthropic` is ready for evals and the demo (week 4 and 6).
7. Uploaded screenshots are deleted 24 hours after upload. Image content is never logged.

## Semantic tree

DS-agnostic: it says _what_ is on the screen, not which component. Zod schema in `packages/events`, not `packages/ai`: rule code-organisation lets `apps/web` import `events` but not `ai`, and the web app needs the schema for plan review. `packages/ai` stays generic and takes a schema as a parameter.

```json
{
  "screen": { "title": "Sign in", "summary": "A form to sign in with email." },
  "regions": [
    {
      "id": "r1",
      "role": "form",
      "label": "Sign-in form",
      "elements": [
        { "id": "e1", "kind": "heading", "text": "Sign in" },
        { "id": "e2", "kind": "text-input", "label": "Email", "text": "name@company.com" },
        { "id": "e3", "kind": "button", "text": "Continue", "emphasis": "primary" }
      ]
    }
  ]
}
```

- `role`: `header`, `navigation`, `form`, `list`, `content`, `actions`, `footer`, `dialog`, `other`.
- `kind`: `heading`, `text`, `text-input`, `checkbox`, `radio`, `switch`, `select`, `button`, `link`, `image`, `icon`, `avatar`, `badge`, `list-item`, `divider`, `other`.
- Text is copied from the screenshot. Unreadable text is `""`, never invented (rule ai-layer 10).

## Approach

Four PRs, each one deployable on its own:

| PR                                                        | Content                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · API base (done 2026-12-01, PR `feat/api-db-base`)     | `docker-compose.yml` (pgvector/pgvector:pg17), `packages/db` (Drizzle schema: `projects`, `screens`, `ai_calls`; migrations), `apps/api` NestJS skeleton with health check, config validated by zod, Vitest with SWC                                                                                             |
| B · AI layer (done 2026-12-01, PR `feat/ai-layer`)        | `packages/ai`: our own `AiProvider` interface; `fake` and `google` providers (Claude in week 4, questions 5 and 6); prompts in `prompts/*.md` with version; `traceCall` that writes `ai_calls`; timeout, abort, retry with backoff on 429 and 503; price table. `packages/events`: zod schemas of the SSE events |
| C · Analyze (done 2026-12-01, PR `feat/analyze-endpoint`) | `POST /projects` (upload), `POST /projects/:id/screens/:screenId/analyze` → SSE. `streamObject` partial output → `region.found` and `element.found` events; final tree validated by zod; up to 2 repairs; `PUT …/plan` saves the reviewed tree                                                                   |
| D · Web (done 2026-12-01, PR `feat/web-analyze`)          | `apps/web` (Next.js, Acme DS): upload page, analyze view with the hand-written SSE reader, Cancel and Retry, plan review editor, Approve. `/api/*` is proxied to the API, so the browser sees one origin                                                                                                         |

| Need                     | Choice                                                                               | Why                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| API framework            | NestJS 12                                                                            | Decision `nestjs-api`                                                               |
| Run Nest with decorators | SWC (`@nestjs/cli` builder, `unplugin-swc` in Vitest)                                | Node type stripping and esbuild do not emit decorator metadata, which Nest DI needs |
| Database                 | Postgres 17 + pgvector, Drizzle, `postgres` driver                                   | pgvector ready for week 5 RAG; SQL stays visible                                    |
| Model calls              | `ai` + `@ai-sdk/google` + `@ai-sdk/anthropic`                                        | Decision `own-sse-events`: AI SDK on the server only                                |
| Uploads                  | Local folder `.data/uploads/` in development; deleted after 24 h by a job in the API | No new service before deploy (week 6)                                               |
| Web                      | Next.js 16 App Router                                                                | Spec, section 10                                                                    |
| HTTP tests               | `supertest`                                                                          | Calls the Nest app in tests without a port                                          |
| Upload types             | `@types/multer`                                                                      | Types for `Express.Multer.File` in the upload endpoint                              |

The SSE event list changes: `region.found` joins, and `element.found` carries the region id. The spec list is updated in the same PR.

### Notes for PR D (from the review of PR C)

- `screen.done` replaces the streamed preview. A stream that ends without `done` or `error` is an error.
- A browser abort must close the proxied connection to the API, so the model call stops.
- The `/api` proxy must not compress or buffer `text/event-stream`.

### Notes for PR C (from the review of PR B)

- Model partials are not checked against the schema. The API emits `region.found` and `element.found` only for complete elements that pass `semanticElementSchema`, and only once per id.
- `ai_calls.cost_usd` is a Drizzle `numeric`, so the Postgres trace sink converts the number to a string.

### UI plan for PR D (frontend-design, 2026-12-01)

The web app is the tool, not the product being rebuilt. It uses Acme DS and its default theme, so color and type are fixed: Space Grotesk headings, Inter body, `#FFD369` as a fill only. The choices below are layout, copy and one memorable moment.

- **Memorable moment:** the plan writes itself beside the screenshot. Each region and element appears in reading order as the model finds it, with its kind as a `Badge`. A new row gets a short highlight; with `prefers-reduced-motion` it appears without motion. Nothing else on the page moves.
- **Upload page:** one task, one control. Heading "Rebuild a screen in your design system", one line of help, a file picker with "PNG, JPEG or WebP, up to 5 MB". No marketing, no feature list.
- **Analyze and review page:** two columns from 1024 px; one column below, screenshot first.

```
┌ screenshot (stays in view) ┐  ┌ Sign in · 2 regions, 5 elements ─┐
│                            │  │ Header                           │
│                            │  │  [heading]  Sign in      ↑ ↓ Edit │
│                            │  │ Form                             │
│                            │  │  [text-input] Email      ↑ ↓ Edit │
│                            │  │  + Add element                   │
└────────────────────────────┘  │ [Cancel]  /  [Approve plan]      │
                                └──────────────────────────────────┘
```

- **Edits:** Edit opens a `Dialog` with the label (`FormField` + `Input`), the kind (select) and Delete. Move up and down are icon buttons with labels for screen readers. One primary action per state: Cancel while streaming, Approve plan after `screen.done`.
- **Copy:** actions keep one name. "Approve plan" gives "Plan approved". Errors say what happened and show Retry ("The model is busy. Try again in a minute.").
- **Review against the brief:** the first draft had a hero with a sample before-and-after. Removed: the person came to do one job, and the live stream is the demo.

## Proof

- **Unit (fake provider):** provider selection by env; retry on 503 then success; timeout ends with status `timeout`; abort ends with status `cancelled`; each case writes one `ai_calls` row with the right fields; semantic tree schema accepts the example and rejects invented kinds; repair sends the zod errors back and stops after 2.
- **API integration (Postgres in Docker, fake provider):** upload → analyze → the SSE stream has `step.started`, `region.found`, `element.found`, `screen.done`, `usage`, `done` in order; a client disconnect stops the call and writes `cancelled`; a file over 5 MB or a PDF is refused with 400.
- **E2E (Playwright, fake provider):** upload a fixture screenshot, see elements appear, Cancel stops the stream, edit and delete an element, Approve saves the plan; axe passes on each page, light and dark.
- **Manual (Gemini):** one real sign-in screenshot from our own DS story, streamed in the browser. Result noted in the PR; not used as a quality number.
- **Fixture screenshots:** PNGs captured from our own Storybook stories (sign-in, billing), so no real product or person appears in the repo.

## Rules touched

- ai-layer 1–8, 10: all apply. Rule 9 (eval results on prompt change) starts in week 4; until then the PR shows the manual Gemini run.
- code-organisation: new packages `ai`, `events`, `db`, apps `api`, `web`, as in its table. Rule 6: each new dependency is in the table above.
- design-system quality floor: applies to `apps/web`.

## Decisions

- New: **`ai-provider-per-environment`** — `fake` in tests and CI, `google` free tier in development, `anthropic` for evals and the demo. Gemini free-tier results are never quality evidence.
- New: **`semantic-tree-format`** — the format above.
- New: **`web-proxies-api`** — the web app proxies `/api/*` to the API; no CORS.

## Facts checked while planning (2026-12-01)

- `GEMINI_API_KEY` in `.env` works; `.env` is git-ignored.
- `gemini-2.5-flash` is closed to new users (404). The API itself points to `gemini-3.8-flash`.
- `gemini-3.8-flash` and `gemini-flash-latest` answered **503 "high demand"** on several tries. Retry with backoff is needed from day one, and a Gemini failure must show Retry, not break the page.

## Claims checked

`claim-checker` checked 10 claims about the repo (decisions, rules, spec events, `.env` ignored, no `apps/`, no compose file, no decorator flags). All are true (2026-12-01).

## Question ledger

| #   | Question                                                | Answer                                                                                                                           |
| --- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default Gemini model, and what happens on repeated 503? | `gemini-3.8-flash` in `AI_MODEL_ANALYZE`; 2 retries (1 s, 4 s), then an error with Retry; no silent fallback (owner, 2026-12-01) |
| 2   | Plan review: which edits?                               | Rename, change kind, delete, add, move up or down with buttons; no drag and drop (owner, 2026-12-01)                             |
| 3   | Screenshot storage before deploy                        | `.data/uploads/`, git-ignored, deleted after 24 h (owner, 2026-12-01)                                                            |

| 4 | PR A runs the API in development with `@swc-node/register`, not the `@nestjs/cli` SWC builder in the Approach table. It also adds `supertest` (HTTP tests) and `drizzle-kit` (migrations), which the table does not list. There is no `build` or `start` script yet. Accept this, and add the production build with the deploy in week 6? Or add `@nestjs/cli` with `nest build` and `nest start` now? | Deferred: `@swc-node/register` for development now; the production build and start come with the deploy in week 6, when a server needs them (owner, 2026-12-01) |
| 5 | Which SDK for Claude, and what is the provider interface? | Our own small `AiProvider` interface. Claude through the official `@anthropic-ai/sdk`; Gemini through `@ai-sdk/google`; `fake` with no SDK (owner, 2026-12-01) |
| 6 | Does the Claude provider ship in PR B? | No. It comes in week 4 with evals, when a real call can test it. PR B ships `fake` and `google` (owner, 2026-12-01) |
| 7 | Rule ai-layer 3 says "show placeholders" after 2 failed repairs, and `fallback` means "fell back to placeholders". What does Analyze show after 2 failed repairs? | (a): an error with Retry; `fallback` stays false. Plan review already checks every Analyze result, and an error is more honest than a half-empty plan. Placeholders stay for component trees (Map). Rule ai-layer 3 updated (owner, 2026-12-01) |
| 8 | PR D needs a select, a file picker, an image and a two-column template. Acme DS has none, and DS rule 7 forbids `className` in `apps/web`. Where do they go? | Into Acme DS first, in a separate PR before D: `Select` (Radix), `FileInput`, `Image`, `Split` template, each with stories, axe and manifest entries. Map (week 3) can use `Select` too (owner, 2026-12-01) |

No open questions.
