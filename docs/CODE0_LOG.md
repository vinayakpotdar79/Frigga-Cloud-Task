# Code0 development log

> Fill in each entry with what REALLY happened while you used the Code0 extension in VS Code.
> Evaluators check that you can explain and validate the work, so be specific and honest.
> Delete this note and any unused template when you are done.

Setup used: Code0 (CodeZero) in VS Code, provider: `<OpenRouter free model / Claude Code / ...>`, mode: `<Normal / Auto / Planned / Coffee>`.

## Activity template

**What I asked Code0:** (the actual prompt or plan request)

**How it helped:** (what it produced or explained)

**What I verified myself:** (commands run, edge cases tried, code I read and understood, things I changed or rejected)

**Outcome:** (final result: file/commit, test count, bug fixed)

---

## Suggested activities (do these in Code0, then record the real result)

### 1. Understand the codebase (Chat + Code Graph / Functions trace)
Add `backend` to the Code0 index. Ask: "Trace what happens from `POST /api/webhooks/github/:projectId` to the database." Open the Code Graph for the `webhooks`, `runs` and `projects` modules.
- Verify: follow the same path by hand (`webhook.routes.js` -> `webhook.controller.js` -> `signature.js` -> `webhook.service.js` -> `run.service.js`) and confirm Code0's answer.

### 2. Security review (Security Reviewer agent)
Ask the Security Reviewer to audit `backend/src`: HMAC check, JWT handling, ownership checks, secrets in code, rate limiting.
- Verify each finding yourself. Decide which are real (for example: the webhook secret is stored in plain text, no limit on webhook requests) and which are false alarms. Record what you changed.

### 3. Tests (Test Writer agent)
Ask the Test Writer for extra tests in `backend/tests`, for example: stats with `days=365`, a webhook payload with a missing `head_sha`, a very large page number in the runs list.
- Verify: run `npm test`, then break the code on purpose (change `success / (success + failure)` in `stats.service.js`) and confirm a test fails. A test that cannot fail is useless.

### 4. Bug hunt (Bug Hunter agent)
Ask it to look for edge-case bugs in `stats.service.js` (for example how timezones affect the per-day grouping, which uses UTC dates).
- Verify: reproduce the problem with seed data before accepting a fix.

### 5. Planned mode feature
Plan and build one small feature (for example an optional `branch` filter on the stats endpoints, or a "slowest runs" list). Review the plan and the diffs before approving.
- Verify: add a test and try it in the UI.
