# 003 · Manifest, renderer and codegen stub

- **Spec:** 000-mvp, F2 (manifest), F3 (renderer), F9 (export, stub only)
- **Size:** Normal
- **Status:** Done 2026-12-01

## Behaviour

When this work is done:

1. `pnpm --filter @transpose/manifest build` reads `packages/ds` and writes `manifest.json`. For each component: name, level, description, props (name, type, allowed values, default, required), slots, and the text of its MDX doc. It also lists the allowed icons and the spacing steps.
2. `@transpose/manifest` exports zod schemas built from the manifest:
   - `componentTreeSchema`: a tree is valid only if every component exists and every prop has an allowed value.
   - `validateTree(tree)` returns the tree or a list of errors with a JSON path, for example `children[2].props.variant: expected primary | secondary | ghost`.
3. `@transpose/renderer` exports `<TreeRenderer tree={…} />`. It renders a valid tree with Acme DS components. An unknown component or invalid props render a visible `Placeholder` with the reason. It never crashes.
4. `@transpose/codegen` exports `treeToTsx(tree, { componentName })`. It returns a TSX file that imports from `@transpose/ds`. The same tree always gives the same text. The output passes `tsc`.
5. `pnpm check` fails when a DS component is not exported, has no MDX doc or no doc comment. The manifest is built before tests in every run, so it cannot be older than the DS source.

## Component tree format

```json
{
  "component": "Panel",
  "props": { "title": "Billing" },
  "slots": {
    "actions": [{ "component": "Button", "props": { "variant": "primary" }, "children": ["Change plan"] }]
  },
  "children": [{ "component": "Text", "children": ["Pro plan, paid yearly."] }]
}
```

- `children` holds nodes or plain strings.
- `slots` holds props of type `ReactNode` other than `children`: `Panel.actions`, `Dialog.trigger`, `Dialog.actions`.
- No functions, no `className`, no `style`. Event handlers (`onClick`, `onCheckedChange`) are not part of a tree.

## Approach

```
packages/manifest/
  src/extract.ts          read props from DS components (react-docgen-typescript)
  src/build.ts            write dist/manifest.json, check coverage
  src/schema.ts           zod: node schema + per-component props schemas from the manifest
  src/validate.ts         validateTree with JSON paths
packages/renderer/
  src/registry.ts         component name → DS component (typed against the manifest)
  src/TreeRenderer.tsx    validate per node, render, Placeholder on error
  src/Placeholder.tsx
packages/codegen/
  src/tree-to-tsx.ts      deterministic printer, sorted imports, Prettier format
```

| Need                  | Choice                                | Why                                                                                        |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------ |
| Read props from TSX   | `react-docgen-typescript`             | Uses the TypeScript compiler, so union types become enum values; no hand-written duplicate |
| Validation            | `zod` 4                               | Rule typescript-react 2; also the format for model output later                            |
| Format generated code | `prettier` (already a dev dependency) | Same style as the repo                                                                     |

## Proof

- Unit tests: extraction of each prop kind (enum, boolean, string, number, slot); the build fails when a component is missing.
- `validateTree`: valid trees pass; unknown component, wrong enum value, missing required prop, `className` in props, a function value all fail with the right path.
- Renderer: stories with a valid tree (sign-in screen), a tree with one bad node (the rest renders, the bad node shows a Placeholder), all run with axe in light and dark.
- Codegen: snapshot of the sign-in tree; the generated file passes `tsc`; same tree twice gives the same text.

## Rules touched

- code-organisation: new packages `manifest`, `renderer`, `codegen` as in its table. Rule 6: new dependencies `react-docgen-typescript` and `zod`, needed above.
- ai-layer 4: the model returns data; code comes from `codegen` only. This plan builds that path.
- design-system 7: trees cannot carry `className` or `style`.

## Decisions

- New: `component-tree-format` (the JSON format above, with slots).

## Question ledger

| #   | Question                                 | Answer                                                                          |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------- |
| 1   | Where does the manifest come from?       | Read from the TSX prop types with `react-docgen-typescript` (owner, 2026-12-01) |
| 2   | `ReactNode` props other than `children`? | Named `slots` in the tree (owner, 2026-12-01)                                   |
| 3   | Is `manifest.json` committed?            | No. Built before typecheck and tests (owner, 2026-12-01)                        |

No open questions.
