# A link between screens is a row of `flow_links`, not a part of the component tree

- **Status:** Accepted
- **Date:** 2026-12-07
- **Spec:** 001-flows

## Context

A flow needs links: a control of one screen leads to another screen. `Button` has no link prop, and its doc says to use a link, not a button, to go to another page. The same component tree is rendered, edited by patches and exported.

## Decision

A link is a row in `flow_links`: the project, the screen it starts from, a JSON Pointer to the control, and the target screen. `clickableNodes` lists the controls that a link can start from. `linkIsValid` checks that a pointer still points at a control. The server does not change links when a tree is saved. The web app checks each link against the tree on show, and a link that fails is ignored in the preview and shown as broken on the flow map.

## Alternatives considered

- **An `href` prop on `Button`.** Rejected: the DS says a button does not navigate, and a model could write a wrong target into the tree.
- **A new `Link` component.** Rejected: the model would have to place it, and the screen would change when the person only wants to connect screens.

## Consequences

**Positive**

- The tree stays as the model, the renderer and the patches know it.
- Export of a flow (spec 003) reads one table.

**Negative**

- A pointer can go out of date after a chat edit. The check on show and the broken state on the map show this to the person. A link does not follow its control.

## Conditions for review

Review when links must survive edits (give each node a stable id), or when the DS gets a `Link` component.

## See also

- [plan 008](../plans/008-flows.md)
- [json-patch-subset](json-patch-subset.md)
