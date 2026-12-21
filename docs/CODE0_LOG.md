# Code0 development log

How I used the Code0 (CodeZero) VS Code extension while building BuildPulse, with what I asked, what it did, what I checked myself, and the outcome. Five activities, in the order I did them. Test counts are the backend suite: 49 -> 64 -> 76 -> 97 -> 114.

**Setup**
- Code0 in VS Code, AI provider **Claude** (the Claude Code CLI that Code0 drives), model Sonnet 5.5, chat mode **Auto**. Activity 5 ran in planning mode (the chat header shows the `planning` badge).
- Repository indexed through the Files view (`+`). Agents used: Code-Zero (lead), Security Reviewer, Test Writer, Bug Hunter.
- **Disclosure:** the application was first scaffolded with Claude Code in a terminal, *before* Code0 was used. The five activities below are the Code0 work. After each one I also had Claude Code, in a separate session, re-read the diff, re-run the tests and try to break the new code. Those second-reviewer checks are marked **(second review)** so it is clear what was Code0's output and what was verification.

| # | Activity | Code0 feature / agent | Commit |
| --- | --- | --- | --- |
| 1 | Understand the webhook request path | Chat, Functions tab, Graph tab (Code-Zero) | none (read-only) |
| 2 | Security audit and fixes | Security Reviewer, then Code-Zero | `8fa4359` |
| 3 | Edge-case tests | Test Writer | `3c19559` |
| 4 | Bug hunt and fixes | Bug Hunter, then Code-Zero | `3b83eae` |
| 5 | Branch filter feature | Planned mode (plan, questions, tasks) | `b9dbe87`, `31186ef`, `dfddc6c`, `2940ba1` |

---

## Activity 1: Understand the code (Chat, Functions, Graph)

**What I asked Code0:** in Chat with the Code-Zero agent:
> Trace a request from POST /api/webhooks/github/:projectId all the way to MongoDB. List each file and function in order, and what each step checks.

**How it helped:** it searched the index, read the files and returned an ordered trace: global middleware in `app.js` (helmet, cors, morgan, `express.json` with the `verify` hook that keeps the raw body), then `webhook.routes.js`, then `receiveGithub` in `webhook.controller.js` with its checks in order (ObjectId guard, project lookup with the hidden secret, HMAC signature, event type, action, repository match), then `parseWorkflowRun`, then the single `upsertRun` write and the unique index that makes it idempotent. It also listed the error paths and noticed there was no rate limiter on the webhook route. The **Functions** tab grouped the code into a "GitHub webhook intake" feature and drew the same chain; the **Graph** tab showed how the `webhooks` module depends on `runs`, `projects` and `utils`.

**What I verified myself:** I opened each file it named and ticked off every step (middleware order, check order in the controller, the length check before `timingSafeEqual`, the single `findOneAndUpdate`, the unique index). The trace was accurate, including the line reference. Two small inaccuracies I noted: the Functions tab describes the feature as receiving "push events" (the endpoint actually handles `workflow_run` and ignores `push`), and the file-level graph does not show `run.model.js`, which `run.service.js` uses for the write.

**Outcome:** a verified picture of the request path, plus one real finding (no webhook rate limit) that fed Activity 2. No code change.

![Trace answer, part 1](screenshots/code0-1-trace-chat-1.png)
![Trace answer, part 2 and observations](screenshots/code0-1-trace-chat-2.png)
![Functions tab: GitHub webhook intake](screenshots/code0-1-functions.png)
![Graph tab: webhooks module](screenshots/code0-1-graph.png)

---

## Activity 2: Security audit, then fix (Security Reviewer)

**What I asked Code0:** with the **Security Reviewer** agent:
> Audit backend/src for leaked secrets, injection, auth mistakes and risky dependencies. Rate each finding by severity and show the file and line.

Then, with Code-Zero, I asked it to fix the findings I judged real: add `trust proxy` and a webhook rate limiter, type-check the webhook payload fields, and hide the webhook secret from the shared demo account, with tests.

**How it helped:** it read every file in `backend/src`, ran `npm audit` (0 vulnerabilities), searched all commits for secrets (none) and returned 7 severity-rated findings, plus a "checked and fine" list (HMAC verification, ownership checks, zod validation, bcrypt, no secrets tracked). The fix run changed `app.js`, `webhook.service.js` and `project.controller.js` and added 15 tests (49 -> 64).

**What I verified myself:** I read the code for each finding and sorted them:
- **Real, fixed:** no rate limit on the webhook plus missing `trust proxy` (on Render every visitor would share one IP bucket); webhook fields not type-checked (a signed `run_attempt: {"$gt":0}` could reach the DB filter); the shared demo account could read the project's webhook secret.
- **Real but low, accepted:** 404 vs 401 reveals whether a project id exists (ObjectIds are not guessable); 7-day JWTs with no revocation; webhook secret stored in plain text (HMAC needs the raw value). These are listed under known limitations in the README.
- **Partly a false alarm:** "weak JWT secret fallback". `env.js` throws on a missing `JWT_SECRET` unless `NODE_ENV=test`, so the fallback cannot be used in production.
I read the diff, ran the suite, and **(second review)** found one weakness in Code0's fix: it keys the webhook limit by client IP, but GitHub delivers from a small set of shared IPs, so keying by project id would be more accurate. That is recorded as a known limitation and is still open.

**Outcome:** commit `8fa4359`, 64 tests passing. Three real issues fixed, four consciously accepted, one false alarm identified.

![Audit prompt, tool calls and finding 1](screenshots/code0-2-security-audit-1.png)
![Findings 1 to 6](screenshots/code0-2-security-audit-2.png)
![Finding 7, checked-and-fine list, overall risk](screenshots/code0-2-security-audit-3.png)
![Fix summary: 64 tests](screenshots/code0-2-security-fixes.png)

---

## Activity 3: Edge-case tests (Test Writer)

**What I asked Code0:** with the **Test Writer** agent, for edge-case tests in the existing style for the stats and webhook modules (the `days` limit, a payload with no `head_sha`, a page far past the end, the same workflow name on different commits).

**How it helped:** it added 12 tests in `stats.test.js`, `webhook.unit.test.js` and `webhook.integration.test.js` (64 -> 76). Cases include `days=365` accepted and `366` rejected, a pass on one commit and a failure on another *not* being flaky, two flaky commits grouping into one entry, a failure in `CI` with a pass in `Lint` on the same commit not being flaky, a missing or empty `head_sha`, `page=9999` returning an empty page instead of an error, and `page=0` / `limit=101` returning 400. It said plainly what it left out (a concurrent duplicate-delivery race and the exact 365-day boundary, because both depend on timing) and that it had not run the tests against broken code.

**What I verified myself:** I read every test. **(second review)** Because Code0 had not checked that the tests can fail, I broke the code on purpose three times and reverted each time: the success-rate formula (2 tests failed), flaky detection `$all` changed to `$in` (5 failed) and the `days` maximum raised to 400 (1 failed, the "366 is rejected" test). All three were caught, so the new tests do real work.

**Outcome:** commit `3c19559`, 76 tests passing.

![Test Writer summary: 12 tests, 76 passing](screenshots/code0-3-test-writer.png)

---

## Activity 4: Bug hunt, then fix (Bug Hunter)

**What I asked Code0:** with the **Bug Hunter** agent, for edge-case bugs in `stats.service.js` and `webhook.service.js`, each with a way to reproduce it and the smallest fix. Then, with Code-Zero, to apply all five fixes with regression tests.

**How it helped:** it reported five findings and was explicit about which it had reproduced by running them (1 and 2) and which it only read from the code (3 to 5):
1. Non-string optional fields (`head_branch`, `event`, `conclusion`, ...) caused a 500 instead of a 400.
2. `null` / `0` / `true` timestamps were accepted as valid epoch dates (a null start gave a 56-year duration).
3. A run dated year 2999 sat in every stats window.
4. Summary counts did not add up, because skipped runs were counted in `totalRuns` only.
5. Flaky detection grouped by commit only, so two different runs of the same commit (for example a `pull_request` run and a `push` run) were flagged as a re-run.

The fix run added `optionalString` and `toDate` helpers, a 24-hour future-date guard, an `other` count in the summary, and a flaky pipeline grouped by run id (21 new tests, 76 -> 97). Code0 also ran the new tests against the old code: 17 failed there, for the right reasons.

**What I verified myself:** I reproduced bugs 1 to 3 with a script that called `parseWorkflowRun` directly (all three were accepted, as reported), and read the aggregation code for 4 and 5. I judged bug 5 a real definition problem because my README says "re-run". After the fix I ran the suite and **(second review)** checked the live Atlas data: the summary adds up (582 = 499 + 83 + 0 + 0) and flaky detection gives the same results as before. I then broke each fix once and confirmed a test fails: flaky grouping without the run id (1 failed), timestamps accepting `null` again (5+ failed), the future-date guard removed (2 failed), and `other` removed (1 failed).

**Outcome:** commit `3b83eae`, 97 tests passing.

![Bug Hunter report: bugs 1 and 2](screenshots/code0-4-bug-hunter-1.png)
![Bug Hunter report: bugs 3 to 5, checked and fine](screenshots/code0-4-bug-hunter-2.png)
![Fix summary: 97 tests](screenshots/code0-4-bug-fixes.png)

---

## Activity 5: Feature in Planned mode (branch filter)

**What I asked Code0:** in planning mode with Code-Zero:
> Add an optional branch filter to the stats endpoints (summary, duration-trend, workflows, flaky) and a branch dropdown on the project dashboard. Include backend tests.

**How it helped:** Code0 read the stats module and the dashboard page, then asked two questions before writing anything. I answered: take the branch list from a **new endpoint** (instead of deriving it from the 100 recent runs, which would miss older branches), and let the branch **filter everything** on the dashboard (stats, run strip and Recent runs table). It then wrote a plan (context, decisions, backend and frontend approach, tests, risks, verification) and split it into 4 tasks, which became runnable only after I approved the plan. Each task was committed by Code0 with the task's title:
- `b9dbe87` branch filter in stats validation, service, controller and routes, plus a new `GET /stats/branches`
- `31186ef` backend tests for the filter and the branches endpoint (+17 tests, 97 -> 114)
- `dfddc6c` branch parameter in the API client and the runs table
- `2940ba1` the dropdown on the project dashboard

**What I verified myself:** I read the plan before approving it and checked each diff afterwards. The filter is built in one helper (`matchRuns`), so all five `$match` stages use it, and `branch` is validated as a string (max 200 characters). **(second review)** I broke the code four ways and confirmed tests fail each time: filter never applied (6 failed), flaky totals ignoring the branch (2 failed), the branches endpoint leaking other projects (1 failed) and the length cap removed (1 failed). Code0 could not run the manual UI check with its allowed commands, so I did it in a real browser: with the seeded data, **All branches** showed 582 runs, **feature/cart** showed 95 runs (86.3%, caption "on feature/cart", every row in Recent runs on that branch), **main** showed 303 runs, the selected branch stayed selected when I switched to 7 days, and there were no browser console errors.

**Outcome:** four commits, 114 backend and 17 frontend tests passing, build succeeds, feature verified in the browser.

![Code0 questions before planning](screenshots/code0-5-plan-questions.png)
![The written plan](screenshots/code0-5-plan.png)
![Result in the app: branch filter set to feature/cart](screenshots/dashboard-branch-filter.png)

---

## What Code0 did well, and where I had to judge

- It was strongest at reading and explaining code, and it reported its own confidence and limits ("confirmed by running it" vs "from reading the code", "I did not run them against broken code").
- Its generated tests passed first time because they describe existing behaviour, so a passing suite alone proved little. I checked them by breaking the code.
- Judgement calls were mine: which audit findings were real, whether flaky should mean "same run" instead of "same commit", and the limiter-per-IP weakness above.
