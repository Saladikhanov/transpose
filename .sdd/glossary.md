# Glossary

One term, one meaning. Use these terms in code, docs and prompts.

| Term                 | Meaning                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Screenshot**       | An image of one screen of a product, uploaded by the user                                                                            |
| **Flow**             | An ordered set of 1–5 screenshots that show one user journey                                                                         |
| **Semantic tree**    | The output of Analyze: what is on a screen, with no link to components. Example: `header`, `primary action`                          |
| **Plan review**      | The step where the user approves or edits the semantic tree before Build                                                             |
| **Component tree**   | The output of Map: a JSON tree of DS components and props, valid against the manifest                                                |
| **Manifest**         | `manifest.json`: the list of DS components, their props, levels, docs and rules. Generated from code                                 |
| **Repair**           | A new model call that receives the zod errors of an invalid component tree and returns a fixed tree                                  |
| **Placeholder**      | What the renderer shows for an unknown component or invalid props                                                                    |
| **State**            | One version of a screen: default, loading, empty, error, success, disabled, and others                                               |
| **Missing state**    | A state the flow needs that the screenshots do not show                                                                              |
| **Patch**            | A JSON Patch on a component tree, proposed by the model in a chat edit                                                               |
| **Theme**            | A set of token values. Has two axes: brand and mode                                                                                  |
| **Mode**             | `light` or `dark`                                                                                                                    |
| **Token**            | A named design value in DTCG JSON. Layers: primitive, semantic, component                                                            |
| **Level**            | The atomic level of a component: atom, molecule, organism, template                                                                  |
| **Citation**         | A link to a doc file and heading that supports a model statement                                                                     |
| **AI call**          | One request to a model. Each AI call has a row in `ai_calls`                                                                         |
| **Provider**         | The service behind a model call: `fake`, `google` or `anthropic`. Set by `AI_PROVIDER`                                               |
| **Retry**            | A new attempt of the same model call after a 429 or 503, before any output arrived. Different from a repair                          |
| **Event**            | One typed message in the SSE stream from the API to the web app                                                                      |
| **Slot**             | A `ReactNode` prop other than `children`, for example `Panel.actions`. In a component tree it is a named list of nodes under `slots` |
| **Map**              | The second step: it turns the approved semantic tree into a component tree, with tools over the manifest                             |
| **Build**            | The click that starts Map. Nothing is built before it                                                                                |
| **Tool**             | A function that the model can call during a step. Map has `searchComponents` and `getComponentDocs`                                  |
| **Fallback**         | The state of a component tree that is still invalid after 2 repairs. It shows placeholders. `ai_calls.fallback` is true              |
| **Preview**          | The live render of a component tree in Acme DS, in a frame, beside the screenshot                                                    |
| **Selected element** | The one component node that the person chose for a chat edit. Its place is a JSON Pointer path, for example `/children/0/children/2` |
| **Outline**          | The list of the component nodes of a tree with their paths. The keyboard way to select an element                                    |
| **Diff card**        | The card that shows each change of a patch as before and after, with **Apply** and **Discard**. Nothing changes before **Apply**     |
| **Undo**             | The step that puts back the tree from before the last applied patch                                                                  |
| **Link**             | A control of one screen that leads to another screen of the flow. It is a row in `flow_links`, not a part of the component tree      |
| **Flow map**         | The page that shows the screens of a flow in order, with each link. The person changes, removes or confirms the links                |
