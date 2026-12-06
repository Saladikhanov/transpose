# Evals

Data and scripts that measure Analyze and Map. See [plan 007](../.sdd/plans/007-evals.md).

## The dataset

`dataset/<id>/` has three files for each screen:

| File             | What it is                                                    |
| ---------------- | ------------------------------------------------------------- |
| `screen.html`    | The source. Written by hand. It does not use the Acme DS.     |
| `screenshot.png` | A full-page screenshot of `screen.html`. Made by the script.  |
| `label.json`     | What is on the screen. Read from `screen.html` by the script. |

All 20 screens are invented. They have no real product, no real person and no employer screen.

## Rules for `screen.html`

1. `<body data-viewport="390x844">` sets the size of the screenshot: a phone (`390x844`) or a desktop (`1280x800`). The page is shot in full height.
2. `data-region="<role>"` marks a region. The roles are `REGION_ROLES` in `packages/events/src/semantic-tree.ts`. A region is never inside another region. `data-label` on a region is a note for people. The scorers do not use it.
3. `data-el="<kind>"` marks one element. The kinds are `ELEMENT_KINDS` in the same file. An element is never inside another element, and it is visible.
4. The text of an element is its text content. An input uses its value, or its placeholder when it has no value. A select uses the selected option.
5. `data-text=""` gives an empty text, for a picture, an icon or a switch. Any other `data-text` must have the same characters as the visible text. It is only a way to write the spaces between cells.
6. `data-label` on an element is the visible label of an input. The label must be visible on the page. Do not add a label that the screen does not show.
7. `data-emphasis="primary"` marks the main action of the screen. One element at most.
8. All visible text is inside an element, and every element is inside a region. A field with a value or a placeholder, and an image with `alt` text, is an element too. The script stops with an error if not.
9. The text is invented. Use `example.com` addresses and made-up names.

## Choices for the label

- A row of a list is one `list-item`. Its text is the text of its cells, joined with single spaces. The header row of a table is one `text`.
- A checkbox and a radio button carry the text beside them. A switch has an empty text, and the text beside it is a separate `text`: the text is not part of the control.
- A `heading` is the title of a screen or of a block, or a key figure in a card. A small section title in a list (not bigger than the text) is a `text`. A price in a line of text is a `text`.

## Run the eval

```bash
docker compose up -d db
pnpm db:migrate
pnpm --filter @transpose/evals eval
pnpm --filter @transpose/evals eval:report
```

The command starts the API of this repository on port 4200 with the settings of `.env` (`AI_PROVIDER`, `AI_MODEL_ANALYZE`, `AI_MODEL_MAP` and the key), runs each screen one at a time, and writes `results/<date>-<provider>-<model>.json` after each screen. Analyze reads the screenshot. Map starts from the plan made from the label, so the two numbers do not depend on each other. A run that stops, or a step that fails, is continued by the same command: it repeats only the steps that failed. Add `--fresh` to start again, or `--only login,checkout-mobile` for some screens.

The free tier of Gemini allows 15 requests a minute, and one Map step can use many requests. A step that gets "The model is busy" is tried again after 30 seconds, up to 4 times.

`pnpm check` runs a test that reads the newest results file. It fails when a screen or a prompt changed after the run, or when a number is below the floor in `thresholds.json`. It also fails when `docs/evals.md` is not the report of that file. Commit the results file, `docs/evals.md` and, when you lower the floor, `thresholds.json` with the reason.

## Make the files

```bash
pnpm format
pnpm --filter @transpose/evals dataset
```

Run `pnpm format` first: the label stores the SHA-256 of `screen.html`, and a test fails when the HTML changes after the label was made. The script needs Chromium (`pnpm --filter @transpose/web exec playwright install chromium`).

The screenshots use the system font of the machine that made them. A rebuild on another system changes the pixels but not the labels. Commit the new PNG files only when a screen changes.
