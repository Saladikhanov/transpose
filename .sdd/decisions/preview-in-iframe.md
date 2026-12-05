# The preview of a generated screen runs in a frame

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

A generated screen can use a page template (`Centered`, `Split`). A template renders a `main` landmark and fills the screen height. Inside the web page it would give two `main` landmarks and a wrong height. A person also needs to see the screen at a phone width, and the web page has its own width.

## Decision

The preview is an `iframe` that loads the route `/preview` of the web app. The page sends each component tree to the frame with `postMessage`. The frame answers `transpose:preview-ready` first. Both sides accept a message only from the same origin and from the other window of the pair. The frame draws the tree with `TreeRenderer` inside the Acme theme, so it follows the light or dark mode of the device. The width buttons give the frame a real viewport width: Phone 390 px, Tablet 768 px, Desktop 1280 px. The frame is scaled down (CSS `scale`) to fit its column, so a generated screen shows its real layout for each width.

**What a hostile tree can do.** A tree comes from a model, so the preview treats it as untrusted. The renderer draws only DS components. Two of them load a picture: `Image` and `Avatar`. Both accept only `data:image/`, `blob:` and paths on this site (`isOwnSource`). The route `/preview` also has a content security policy: `default-src 'self'`, `img-src 'self' data: blob:`, `connect-src 'self'`, `frame-ancestors 'self'`, `form-action 'none'`. A picture from another address cannot load, and the frame cannot be embedded by another site. The frame has `sandbox="allow-scripts allow-same-origin"`: it blocks top-level navigation, popups, form submits and downloads. It does not isolate scripts, because the same origin is needed for `postMessage`. The policy is the real guard.

The frame is a raw element with `style` in the web app, and so is the selection outline inside it (decision `preview-selection-with-wrapper-nodes`). The DS has no component for the frame on purpose: a DS component can appear in a model tree, and a frame in a tree could load any address.

## Alternatives considered

- **Draw the tree in the page, with templates turned into plain blocks.** Rejected: it needs a new prop on the templates, it cannot show a real screen width, and it keeps nested landmarks.
- **A DS `Frame` component.** Rejected: the manifest would list it, and the model could write a frame with any `src`.

## Consequences

**Positive**

- The generated screen has its own document: its own landmarks, viewport and CSS.
- A width switch shows how the screen behaves on a phone.
- axe checks the frame as part of the page in the end-to-end tests.

**Negative**

- The policy needs `'unsafe-inline'` for scripts and styles, because Next.js adds inline scripts. A nonce is the next step.
- The page sends the whole tree for each partial update. Trees are small (about 1 KB), so this is fine now.
- The frame loads the app again (about one more request) and the first tree comes after the ready message.

## Conditions for review

Review if trees get large. The preview reacts to clicks in the frame since plan 006 (selecting an element), and this decision still holds for it. Review again for the flow map in week 5.

## See also

- [component-tree-format](component-tree-format.md)
- [map-streams-valid-partial-trees](map-streams-valid-partial-trees.md)
