# The renderer can wrap each node in an invisible marker, so a click finds its node

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

Chat edits start with the choice of one element (plan 006). The owner chose a click in the preview. The preview shows a screen of DS components in a frame. A DS component takes no mark from outside: `Button`, `Input` and `FileInput` pass native props on, but `Stack`, `Inline` and `Panel` list their props and pass nothing on. A mark in a prop would also be a way for a model to write an attribute into a tree.

## Decision

`TreeRenderer` has a `selectable` mode, off by default. In this mode, each component node (and each placeholder) is inside a `span` with `display: contents` and `data-node-path` set to the node path (`children[0].children[2]`). The span has no box, so the layout does not change. The frame listens for `click` in the capture phase, finds the nearest marked `span` of the target, stops the click, and sends the path to the page with `postMessage`. The page turns it into a JSON Pointer (`nodePathToPointer`) for the patch code.

The frame draws an outline around the selected node: the box of the first and last element of its `span`. A one-node slot gets no `span`, because its parent passes props and a ref to it (`Dialog.trigger`). Such a node is selected from the outline list.

The mode is on only while the person selects. A normal preview, the renderer tests and the export have no `span`. A unit test shows that, without the spans, the markup is the same as without the mode.

The list of elements (a closed `details` with a button for each node) is the keyboard way to select. A click in a frame cannot be reached with a keyboard.

## Alternatives considered

- **A DS prop or a `data-` attribute on each component.** Rejected: layout components pass no attributes on, and a model could write an attribute into a tree.
- **Compute the node from the position of the click.** Rejected: it needs the box of each node, and the renderer does not know them.
- **Only the list, with no click.** Rejected by the owner: a click on the thing itself is what a person expects.

## Consequences

**Positive**

- No change to the DS or to the tree format.
- The selection works for every component, also a future one.

**Negative**

- Clicks in the frame are not delivered to the screen while selecting. The toggle "Select element" turns this off, so the screen can be used.
- `display: contents` has had accessibility problems for some elements in some browsers. The `span` is a generic element with no role, and axe passes in both modes. Check again when a component with a special role (a table) is added.
- A node in a one-node slot cannot be selected by a click.

## Conditions for review

Review if a browser shows a layout difference with the spans, or if a component with its own role breaks.

## See also

- [preview-in-iframe](preview-in-iframe.md)
- [edit-patches-stay-in-the-selected-node](edit-patches-stay-in-the-selected-node.md)
