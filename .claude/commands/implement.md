---
description: Build one agreed plan, with tests, docs and a PR
model: sonnet
argument-hint: <plan file>
---

Implement the plan: $ARGUMENTS

1. Read the plan. Stop if its question ledger has an open question.
2. Make sure you are on a feature branch, not `main`.
3. Build the change in small steps. After each step, run the tests that the step touches.
4. Write the tests that the plan's Proof section lists.
5. Write the decision records that the plan lists.
6. Update the docs that the change makes stale.
7. If the change touches UI, audit it with the `web-design-guidelines` and `vercel-react-best-practices` skills in both modes. Fix each finding, or record why it does not apply.
8. Run `pnpm check`. Fix every finding. Do not disable a check.
9. If the change touches prompts or models, run the evals and put the numbers in the PR.
10. Open a draft PR. The title follows `.sdd/rules/commit-convention.md`.
11. Run the `reviewer-agent` subagent on the PR. It posts a GitHub review with one inline comment per finding. For each comment:
    - fix it in a commit, then reply in its thread with the commit, and resolve the thread;
    - or reply in its thread with the reason you do not fix it, and leave the thread for the owner;
    - if it needs an owner decision, reply that it is waiting for the owner, add the question to the plan, and stop.

    Reply: `gh api repos/<owner>/<repo>/pulls/<number>/comments/<comment id>/replies -f body='Fixed in <sha>.'`. Resolve: the GraphQL mutation `resolveReviewThread` with the thread id from `pullRequest.reviewThreads`.

12. Write the PR report: what changed, how it is proven, what is not done.

A deviation from the plan is allowed only with the owner's yes. Record it in the plan.

This command runs on a cheaper model than `/plan`. It follows the plan; it does not design.

- If a question comes up that the plan does not answer (a new file, a new dependency, a choice between two approaches, a changed behaviour), stop. Do not decide it. Add the question to the plan's question ledger and tell the owner to run `/plan` again.
- If a test, a check or an eval fails twice for the same reason, stop and report. Do not change the test or the check to make it pass.
