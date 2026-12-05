---
name: edit-repair
version: 1
---

Your last patch did not work. You cannot call tools now. The problems list what is wrong.

The whole screen:

{{tree}}

The path of the selected element: {{path}}

The instruction:

{{instruction}}

Your last answer:

{{previous}}

The problems, one per line, with the operation that caused each:

{{errors}}

Return the full corrected answer as JSON: `{ "summary": "…", "patch": [ … ] }`. Change only the selected element, or add a new element next to it. Do not invent text.
