# Design

Acme DS is the demo design system of Transpose. This file holds its direction, its default theme and a log of small design choices. The rules are in [.sdd/rules/design-system.md](../.sdd/rules/design-system.md).

## Direction

- Neutral structure, so screenshots of any product fit into it.
- One strong accent, used as a fill only.
- Light and dark modes from day one. Both pass WCAG 2.1 AA.
- White label: a brand theme changes token values, never components.

## Default theme

Palette source: Color Hunt `222831 · 393E46 · FFD369 · EEEEEE`. Fonts: Space Grotesk for headings, Inter for body text. Radius: 4 px.

| Semantic token              | Dark        | Light       |
| --------------------------- | ----------- | ----------- |
| `color.surface.page`        | `#222831`   | `#EEEEEE`   |
| `color.surface.raised`      | `#393E46`   | `#FFFFFF`   |
| `color.border.default`      | `#4A505A`   | `#D6D6D6`   |
| `color.border.control`      | `#A8ADB4`   | `#4F5560`   |
| `color.text.primary`        | `#EEEEEE`   | `#222831`   |
| `color.text.muted`          | `#A8ADB4`   | `#4F5560`   |
| `color.text.accent`         | `#FFD369`   | `#8A5F00`   |
| `color.action.primary`      | `#FFD369`   | `#FFD369`   |
| `color.action.on-primary`   | `#222831`   | `#222831`   |
| `color.action.primary-edge` | `#FFD369`   | `#8A5F00`   |
| `color.indicator.active`    | `#FFD369`   | `#222831`   |
| `color.focus.ring`          | `#FFD369`   | `#222831`   |
| `color.overlay.scrim`       | `#11141AB3` | `#11141AB3` |
| `color.feedback.danger`     | `#FF8A80`   | `#B3261E`   |

These values are a first draft. The contrast check on declared pairs decides.

## Quality floor

See [design-system rules, Quality floor](../.sdd/rules/design-system.md#quality-floor).

## Decisions log

Newest last.

- 2026-11-27: direction "bold contrast" chosen from three options (neutral, warm, bold).
- 2026-11-27: lime accent replaced by the Color Hunt palette with yellow `#FFD369`.
- 2026-11-27: accent is a fill only. In light mode, links use `color.text.accent` `#8A5F00`, because yellow text on white is about 1.4:1.
- 2026-11-27: in light mode the progress indicator and the focus ring use `#222831`, not yellow, for the same reason.
- 2026-11-27: in light mode the yellow button gets a thin darker edge, so its shape stays visible on white.

- 2026-11-27: Space Grotesk for headings only; Inter for body text, because it reads better in forms, tables and long text.

- 2026-11-27: new token `color.border.control` for input borders. `color.border.default` is too light for a control edge in light mode (about 1.4:1 on white); WCAG 1.4.11 asks 3:1 for the edge that identifies a control. `color.border.default` stays for decorative dividers.
- 2026-11-27: the token build checks 14 declared contrast pairs. All pass in both modes.
- 2026-11-27: new token `color.action.primary-edge` for the primary button edge (light: `#8A5F00`). On hover, the edge turns `color.action.on-primary`, so hover adds contrast.
- 2026-11-27: `color-scheme` follows the mode, so native scrollbars and inputs match dark mode.
- 2026-11-27: a disabled checkbox dims the box only. Its label turns `color.text.muted` instead of 60% opacity, which gave 3.86:1 and failed axe.
- 2026-11-27: the allowed icon set is 43 Lucide icons, listed in `packages/ds/src/atoms/Icon/icons.ts`. The manifest will list the same names.
- 2026-12-01: dialogs dim the page with `color.overlay.scrim` (`#11141A` at 70%) in both modes.
- 2026-12-01: dialogs and other layers render inside the nearest `AcmeProvider`, not at the end of `body`, so a dialog opened in a dark area stays dark.
- 2026-12-01: `FormField` marks required fields with the word "(required)", not only an asterisk, so screen readers say it.
- 2026-12-01: new components for the web app: `Select` and `SelectOption` (Radix), `FileInput`, `Image`, template `Split`. `Select` takes `SelectOption` children, not an `options` array, because a component tree holds only string, number and boolean props.
- 2026-12-01: `Select` and `FileInput` reuse the input tokens (height, padding, radius, border), so all form controls have one shape.
- 2026-12-01: `Image` loads only `data:`, `blob:` and same-site paths, and limits its size to 4000 px. Model output cannot make the preview call another host.
- 2026-12-01: in `Split`, a tall reference scrolls inside its column (up to the screen height minus 4 rem), so the person can compare the bottom of a long screenshot with the plan.
- 2026-12-01: a highlighted `SelectOption` shows the focus ring inside its edge, because the list clips an outside ring.
- 2026-12-01: `Split` puts the reference on the left (5 of 12 columns) from 1024 px, and keeps it in view while the work scrolls. Below 1024 px the reference comes first.
- 2026-12-01: the web app (`apps/web`) uses only Acme DS components and no `className`. The planned highlight of a new row is dropped, because the DS has no motion prop. New rows appear in reading order, and the status line says how many elements were found.
- 2026-12-01: the web app has no manual light or dark switch. It follows the device setting. The DS has no sun or moon icon yet, and the quality floor asks for a manual choice only as an option.
- 2026-12-01: Delete is a button inside the edit dialog, so it takes two steps. There is no extra confirmation and no undo yet.
- 2026-12-01: the page asks the browser to warn before the person leaves while a plan is in progress (`beforeunload`).
- 2026-12-05: the preview of a generated screen runs in a frame with width buttons. The frame has a real viewport width (Phone 390 px, Tablet 768 px, Desktop 1280 px) and is scaled down to fit its column. The frame is the only raw element with `style` in the web app (decision `preview-in-iframe`).
- 2026-12-05: the active width button uses the `secondary` variant and the others `ghost`, so Build screen stays the only `primary` button of the page. The active one also has `aria-pressed`.
- 2026-12-05: a built screen with problems shows a red badge with their number, and a line that says the parts show as placeholders. The badge code loads only then.

- 2026-12-05: after a stop or an error, the preview is hidden, so an unfinished screen is never shown as a result. The button that ends a step gives its focus to the next one (Cancel, Try again).
- 2026-12-05: `Avatar` loads only pictures from `data:image/`, `blob:` or a path on this site, like `Image`. Other sources show the initials.
- 2026-12-05: the badge on a built screen with problems counts placeholders (nodes that show a placeholder), not zod errors.

- 2026-12-05: in the built screen, a click on an element in the preview selects it, and an outline of the element shows the choice. The selection outline uses the focus ring color, 3 px, 2 px offset. It is the second raw element with `style` in the web app: its box is measured (decision `preview-selection-with-wrapper-nodes`).
- 2026-12-05: the button "Select element" turns selecting on and off. It is on after a build. While it is on, the mouse does not reach the screen in the frame (a Select opens on `pointerdown`, so every pointer event is stopped), and the keyboard does. Off, the frame works as a screen.
- 2026-12-05: a button "Choose an element from a list" opens a list of buttons, for selecting without the mouse. A row reads `FormField “Email” in Stack, Centered`, so a screen reader does not read a symbol on each row. The button has `aria-expanded`, a DS focus ring and a 44 px target, which a `details` element does not give.
- 2026-12-05: after "Clear selection", the focus moves to "Select element", because the clear button goes away. When the frame cannot draw an outline for a node, the status line says so.
- 2026-12-05: nothing can be selected while the model builds. The selection is cleared when a build starts.

- 2026-12-05: when an element is selected, a form "What should change?" asks for one change. While the model works there is a status line and **Cancel**. The result is a card "Proposed change" with a badge "Not applied yet", the lines of the change with the value before and after, and **Apply change** and **Discard**. The summary of the model is the subtitle; the lines are the truth.
- 2026-12-05: one `primary` button at a time. **Ask for a change** is `primary`, and `secondary` while a card is open, so **Apply change** is the only `primary` button then.
- 2026-12-05: focus follows the step. **Cancel** takes the focus while the model works, **Apply change** when a card opens, the instruction field after **Discard**, and **Select element** after **Clear selection**.
- 2026-12-05: **Undo last change** is under the preview. When the server refuses the earlier tree (it has problems), Undo does not happen and the page says why, so the screen on show is always the saved one (decision `undo-in-the-browser`). While a tree is saved, nothing can be selected or asked.
- 2026-12-05: after **Apply change** or **Undo last change**, the focus goes to the status line ("Change applied."), so a screen reader reads it and the focus is not lost. **Try again** appears after a failed or stopped question and takes the focus.
- 2026-12-05: the note about placeholders follows the tree on show: an edit that fixes a problem lowers the number, and at zero it says that the problems are fixed.

## Open items

- None.
