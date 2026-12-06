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

1. `<body data-viewport="390x844">` sets the size of the screenshot (a phone) or `1280x800` (a desktop). The page is shot in full height.
2. `data-region="<role>"` marks a region. The roles are `REGION_ROLES` in `packages/events/src/semantic-tree.ts`. `data-label` is optional.
3. `data-el="<kind>"` marks one element. The kinds are `ELEMENT_KINDS` in the same file. An element is never inside another element.
4. The text of an element is its text content. `data-text` replaces it (use `data-text=""` for a picture or an icon). An input uses its value or placeholder. A select uses the selected option. `data-label` is the visible label of an input.
5. A row of a list is one `list-item`. Its `data-text` is the text of its cells, joined with single spaces.
6. All visible text is inside an element, and every element is inside a region. The script stops with an error if not.
7. The text is invented. Use `example.com` addresses and made-up names.

## Make the files

```bash
pnpm format
pnpm --filter @transpose/evals dataset
```

Run `pnpm format` first: the label stores the SHA-256 of `screen.html`, and a test fails when the HTML changes after the label was made. The script needs Chromium (`pnpm --filter @transpose/web exec playwright install chromium`).
