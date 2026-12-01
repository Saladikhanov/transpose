# Rules enforcement

What holds each rule. A rule with "review" has no check yet; add a check when a tool can decide it.

| Rule                                                 | Held by                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Code organisation 1, 2, 5                            | dependency-cruiser in `pnpm check` (week 1)                                                                                                            |
| Code organisation 3                                  | file size check in `pnpm check` (week 1)                                                                                                               |
| TypeScript 1, 4, 7                                   | `tsc --strict`, typescript-eslint `strictTypeChecked` (`no-explicit-any`, `no-unsafe-*`), `noInlineConfig`, `eslint --max-warnings 0` in every package |
| TypeScript 2, 3                                      | review                                                                                                                                                 |
| Design system tokens 3, 7                            | token build in `pnpm check`: layer checks and declared contrast pairs (`packages/tokens/src/build/checks.ts`)                                          |
| Design system components 6                           | each story runs as a test in Chromium, light and dark, and fails on any axe violation (`packages/ds/vitest.config.ts`)                                 |
| Design system components 7 (no `className`)          | `Omit<…, 'className' \| 'style'>` in each component's props type; review                                                                               |
| Design system: accent, contrast pairs                | token build checks `src/contrast-pairs.json` in each mode; accent misuse in components: review                                                         |
| Design system: quality floor 1, 2, 3, 4              | axe in Storybook tests (week 1), Playwright + axe on `apps/web` (week 2), quality floor eval on generated screens (week 4)                             |
| Design system: quality floor 7                       | Lighthouse CI CLS budget (week 6)                                                                                                                      |
| Design system: quality floor 5, 6, 8                 | review, with `web-design-guidelines`                                                                                                                   |
| Design system: UI work                               | review                                                                                                                                                 |
| Code organisation 6 (no new dependency without need) | review                                                                                                                                                 |
| AI layer 10 (no invented content)                    | quality floor eval checks text against the screenshot (week 4)                                                                                         |
| AI layer 4 (code from codegen only)                  | `treeToTsx` output is compared with committed fixtures that pass `tsc`, lint and Prettier                                                              |
| Design system components 7 (no `className`) in trees | `validateTree` rejects unknown props and keys; tests in `packages/manifest`                                                                            |
| AI layer 1                                           | ESLint `no-restricted-imports` for `ai`, `@ai-sdk/*`, `@anthropic-ai/*` outside `packages/ai`                                                          |
| AI layer 6                                           | `runStructured` writes one row per call in a `finally` block; tests in `packages/ai` cover ok, error, timeout, cancelled and early stop                |
| AI layer 7 (timeout, stop on disconnect)             | tests in `packages/ai` (timeout, cancel) and `apps/api` (client disconnect writes `cancelled`)                                                         |
| AI layer 3 (repair at most 2 times)                  | `apps/api` tests: one repair, and fallback after 2 repairs with `ai_calls.fallback`                                                                    |
| AI layer 9                                           | CI eval gate (week 4)                                                                                                                                  |
| Documentation: comments in code                      | `transpose/no-comments` ESLint rule (`packages/eslint-plugin`), with tests                                                                             |
| Documentation 2, 9                                   | doc lint, warnings only (week 2)                                                                                                                       |
| Commit convention: grammar                           | PR title check in CI (`ci.yml`, `pr-title`)                                                                                                            |
| Commit convention: squash merge                      | GitHub ruleset `main`: squash only                                                                                                                     |
| Handbook merge gate: AI review threads               | GitHub ruleset `main`: conversation resolution required; `/implement` step 11 replies in and resolves each thread                                      |
| Commit convention: version                           | release-please (`release.yml`)                                                                                                                         |
| Green CI before merge                                | GitHub ruleset `main`: required checks `check` and `pr-title`                                                                                          |
