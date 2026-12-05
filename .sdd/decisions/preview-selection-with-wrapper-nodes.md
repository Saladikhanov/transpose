# The renderer can wrap each node in an invisible marker, so a click finds its node

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

Chat edits start with the choice of one element (plan 006). The owner chose a click in the preview. The preview shows a screen of DS components in a frame. A DS component takes no mark from outside: `Button`, `Input` and `FileInput` pass native props on, but `Stack`, `Inline` and `Panel` list their props and pass nothing on. A mark in a prop would also be a way for a model to write an attribute into a tree.

## Decision

`TreeRenderer` has a `selectable` mode, off by default. In this mode, each component node (and each placeholder) is inside a `span` with `display: contents` and `data-node-path` set to the node path (`children[0].children[2]`). The span has no box, so the layout does not change. While the mode is on, the frame stops every mouse event at the document, in the capture phase: `pointerdown`, `pointerup`, `mousedown`, `mouseup` and `click`. A `Select` opens on `pointerdown`, not on `click`, so blocking `click` is not enough. A `click` on a node also finds the nearest marked `span` of its target and sends the path to the page with `postMessage`. The page turns it into a JSON Pointer (`nodePathToPointer`) for the patch code. A click on something with no marked node, for example the content of an open `Dialog` (it renders outside the span of its node), selects nothing. The page ignores a select message that arrives while selecting is off.

The frame draws an outline around the selected node: the box that all elements of its `span` take. It measures again after a resize, a scroll, a change of the page size and when the fonts are loaded. When a node has no box (a node inside a placeholder, in a closed `Select`, or in a one-node slot), the frame tells the page, and the status line says that no outline shows. A one-node slot gets no `span`, because its parent passes props and a ref to it (`Dialog.trigger`). Such a node is selected from the list.

The mode is on only while the person selects. A normal preview, the renderer tests and the export have no `span`. A unit test shows that, without the marker spans (removed by nesting, not blindly), the markup is the same as without the mode, and an end-to-end test shows that the boxes of the elements in the frame are the same with selecting on and off.

The list of elements (a button that opens a list, with a button for each node) is the way to select without the mouse. A row reads as `FormField “Email” in Stack, Centered`. The keyboard still reaches the screen in the frame while selecting: Enter on a focused button there selects its node, and typing in an input still works. Only the mouse is blocked.

## Alternatives considered

- **A DS prop or a `data-` attribute on each component.** Rejected: layout components pass no attributes on, and a model could write an attribute into a tree.
- **Compute the node from the position of the click.** Rejected: it needs the box of each node, and the renderer does not know them.
- **Only the list, with no click.** Rejected by the owner: a click on the thing itself is what a person expects.

## Consequences

**Positive**

- No change to the DS or to the tree format.
- The selection works for every component, also a future one.

**Negative**

- The mouse does not reach the screen in the frame while selecting. The toggle "Select element" turns this off, so the screen can be used.
- `display: contents` has had accessibility problems for some elements in some browsers. The `span` is a generic element with no role, and axe passes in both modes. Check again when a component with a special role (a table) is added.
- A node in a one-node slot cannot be selected by a click.

## Conditions for review

Review if a browser shows a layout difference with the spans, or if a component with its own role breaks.

## See also

- [preview-in-iframe](preview-in-iframe.md)
- [edit-patches-stay-in-the-selected-node](edit-patches-stay-in-the-selected-node.md)
