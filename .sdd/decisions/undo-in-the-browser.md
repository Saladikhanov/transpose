# Undo keeps its steps in the browser, and the server saves the tree on show

- **Status:** Accepted
- **Date:** 2026-12-05
- **Spec:** 000-mvp

## Context

A chat edit changes the component tree. The person must be able to undo an applied change (F8). The page has no way to load a project: after a reload there is no screenshot, no screen id and no tree (plan 006, question 3). The owner asked about `localStorage`.

## Decision

The browser keeps the trees in a list in memory (`History`, at most 50 steps). **Apply change** sends the new tree to `PUT …/component-tree`, and puts it on show only when the server has saved it. **Undo last change** sends the earlier tree the same way. The server holds only the tree on show.

`localStorage` is not used: after a reload there is nothing to attach the steps to. When a way to restore a project exists, the steps can move to `localStorage` or to the database.

The tree on show is always the tree that the server saved. When Undo would go back to a tree that has problems (a first tree that Map ended with `fallback`), the server refuses to save it, because an invalid tree breaks codegen and export. Then Undo does not happen: the screen stays as it is, and the page says that Undo stops here and why. An earlier version of this decision showed such a tree anyway. The review of PR #29 showed that this makes the page and the server hold different trees, so an edit would be made for one tree and applied to the other.

## Alternatives considered

- **A version table in the database.** Rejected for now: more work (a migration, an endpoint for the history) for a feature that has no way to be reached after a reload.
- **`localStorage`.** Rejected: see above.

## Consequences

**Positive**

- No new table, no new endpoint beyond the save.
- The server never holds a tree that the person did not apply.

**Negative**

- The steps are lost when the page reloads, as the rest of the page state is.
- Undo cannot go back to a first tree that has problems. The person can build the screen again.

## Conditions for review

Review when a project can be restored after a reload.

## See also

- [edit-patches-stay-in-the-selected-node](edit-patches-stay-in-the-selected-node.md)
