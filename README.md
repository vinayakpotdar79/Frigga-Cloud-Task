# BuildPulse - CI/CD Run Dashboard

[![CI](https://github.com/vinayakpotdar79/Frigga-Cloud-Task/actions/workflows/ci.yml/badge.svg)](https://github.com/vinayakpotdar79/Frigga-Cloud-Task/actions/workflows/ci.yml)

BuildPulse collects GitHub Actions workflow runs through webhooks and turns them into the numbers a team actually asks about: **how often does our pipeline pass, is it getting slower, and which workflow is flaky?**

Built with the MERN stack (MongoDB, Express, React, Node.js) as a full-stack assessment project for Frigga Cloud.

**Live demo:** https://frigga-cloud-task.vercel.app - the login page shows the demo account (`demo@buildpulse.dev` / `Demo@1234`) with a one-click **Open the demo dashboard** button.

| | |
| --- | --- |
| Frontend (Vercel) | https://frigga-cloud-task.vercel.app |
| API (Render) | https://frigga-cloud-task.onrender.com ([health check](https://frigga-cloud-task.onrender.com/api/health)) |
| Database | MongoDB Atlas |
| Source | https://github.com/vinayakpotdar79/Frigga-Cloud-Task |

> The API runs on Render's free tier and sleeps after about 15 minutes without traffic, so the first request after a pause can take 30-60 seconds.

![Dashboard](docs/screenshots/dashboard.png)

## The problem

GitHub shows workflow runs one by one. It does not tell you:

- the success rate over the last 7 / 30 / 90 days,
- whether builds are slowly getting slower,
- which workflow fails and then passes on a re-run with no code change (a **flaky** workflow, which wastes developer time and hides real failures).

BuildPulse answers those questions with one dashboard per repository.

## Features

- Register / log in (JWT, bcrypt-hashed passwords). The login page offers a one-click demo account.
- Add GitHub repositories as **projects**. Each gets its own webhook URL and secret.
- **Webhook receiver** that verifies GitHub's `X-Hub-Signature-256` HMAC signature, ignores unrelated events, and stores finished `workflow_run` events. Duplicate deliveries are safe (idempotent upsert).
- **Dashboard** with a 7 / 30 / 90 day window:
  - health verdict (Healthy / Needs attention / Unhealthy) with the success rate,
  - a **run history strip**: one tick per run, green = passed, red = failed, amber = passed on a re-run (the flaky signal),
  - runs and average duration per day (chart),
  - per-workflow breakdown with its own history strip,
  - **flaky workflow detection**,
  - a **branch filter** that narrows every section of the dashboard to one branch,
  - recent runs table with status / workflow filters and pagination.
- Validation on every endpoint, one consistent JSON error format, loading / empty / error states in the UI, responsive layout.
- Seed script with realistic demo data, a script that sends signed fake webhooks, and a GitHub Actions workflow that runs the tests.

The branch dropdown filters the whole dashboard (here: `feature/cart`):

![Branch filter](docs/screenshots/dashboard-branch-filter.png)

| Projects | Login |
| --- | --- |
| ![Projects](docs/screenshots/projects.png) | ![Login](docs/screenshots/login.png) |

### How the numbers are defined

| Metric | Definition |
| --- | --- |
| Finished run | `success` or `failure`. Cancelled and "other" (skipped, neutral...) runs are counted in the total but ignored for rates and durations, because they say nothing about pipeline health. |
| Success rate | `success / (success + failure) * 100` |
| Average duration | mean of `completed - started` over finished runs |
| Flaky workflow | attempts of the **same run** (same `runId`, different attempt) of a workflow have both a failed and a passed result: someone re-ran it and it passed with no code change. A workflow that fails every time is *broken*, not flaky. Two different runs of the same commit (for example a `pull_request` run and a `push` run) are not a re-run and do not count. |
| Health verdict | 90% and above = Healthy, 75-89% = Needs attention, below 75% = Unhealthy |

## Tech stack

| Layer | Technology |
| --- | --- |
| Database | MongoDB Atlas, Mongoose ODM |
| Backend | Node.js, Express 5, Zod (validation), JWT, bcryptjs, helmet, CORS, express-rate-limit |
| Frontend | React 19, Vite, React Router, Axios, Recharts |
| Testing | Vitest, Supertest, mongodb-memory-server, React Testing Library |
| CI / deploy | GitHub Actions, Render (API), Vercel or Netlify (frontend) |

Plain JavaScript (ES modules) is used on purpose: less tooling, and every line is easy to read and explain.

## Architecture

Frontend and backend are two separate apps that talk over a REST API. GitHub talks to the backend through a signed webhook.

### System overview

```mermaid
flowchart LR
    GH["GitHub Actions<br/>(workflow finishes)"]
    subgraph Backend["Backend - Node.js + Express"]
        WH["Webhook receiver<br/>verifies HMAC signature"]
        API["REST API<br/>auth, projects, runs, stats"]
    end
    DB[("MongoDB Atlas<br/>users, projects, runs")]
    subgraph Frontend["Frontend - React + Vite"]
        UI["Dashboard UI"]
    end
    User(("Developer"))

    GH -- "POST /api/webhooks/github/:projectId<br/>X-Hub-Signature-256" --> WH
    WH -- "upsert run" --> DB
    User --> UI
    UI -- "JSON over HTTP + JWT" --> API
    API -- "Mongoose queries and<br/>aggregation pipelines" --> DB
```

### What happens when a workflow finishes

```mermaid
sequenceDiagram
    participant GH as GitHub
    participant WH as Webhook controller
    participant DB as MongoDB
    participant UI as React dashboard
    participant ST as Stats service

    GH->>WH: POST workflow_run (completed) + HMAC signature
    WH->>DB: load project and its secret
    WH->>WH: recompute HMAC over raw body, constant-time compare
    alt signature invalid
        WH-->>GH: 401
    else event is not a finished workflow_run
        WH-->>GH: 202 ignored
    else repository does not match project
        WH-->>GH: 400
    else valid
        WH->>DB: upsert Run by (project, runId, attempt)
        WH-->>GH: 201 stored
    end
    UI->>ST: GET /stats/summary, /duration-trend, /workflows, /flaky
    ST->>DB: aggregation pipelines
    DB-->>ST: grouped results
    ST-->>UI: JSON
```

### Backend layers

Every backend feature is a module under `src/modules/` with the same layers, so a request always travels the same path:

```mermaid
flowchart TB
    R["routes<br/>URL + middleware (auth, validate)"] --> C["controller<br/>reads the request, sends the response"]
    C --> S["service<br/>business logic and database queries"]
    S --> M["model<br/>Mongoose schema and indexes"]
    M --> DB[("MongoDB")]
    E["errorHandler middleware<br/>one JSON error shape"] -.catches errors from every layer.-> R
```

### Data model

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    PROJECT ||--o{ RUN : records
    USER {
        ObjectId _id
        string name
        string email UK
        string passwordHash
    }
    PROJECT {
        ObjectId _id
        ObjectId owner FK
        string name
        string repoFullName
        string webhookSecret
    }
    RUN {
        ObjectId _id
        ObjectId project FK
        number runId
        number runAttempt
        string workflowName
        string commitSha
        string status
        date startedAt
        number durationSec
    }
```

Indexes that matter:
- `Run (project, runId, runAttempt)` is **unique**, so a webhook delivered twice cannot create duplicates.
- `Run (project, startedAt)` serves every dashboard query, because they all filter by project and time window.
- `Project (owner, repoFullName)` is unique, so you cannot track the same repo twice.

### Repository layout

```
.github/workflows/ci.yml    runs backend + frontend tests and the frontend build
render.yaml                 Render blueprint for the API
backend/
  src/
    config/        env loading, database connection
    middleware/    auth (JWT), validate (Zod), errorHandler
    utils/         ApiError, token helpers, ObjectId guard
    modules/       one folder per feature (model, validation, service, controller, routes)
      auth/        register, login, current user
      projects/    tracked repositories, ownership checks
      webhooks/    signature check, payload parsing, receiver
      runs/        run model, upsert, paginated listing
      stats/       aggregation pipelines (summary, trend, workflows, flaky)
    scripts/       seed.js, send-test-webhook.js
    app.js         builds the Express app (used by server and tests)
    server.js      connects to MongoDB and starts listening
  tests/           Vitest + Supertest
frontend/
  src/
    api/           Axios client and one function per endpoint
    context/       AuthContext (login state)
    hooks/         useFetch (data, loading, error)
    components/    reusable UI pieces (RunStrip, DurationChart, tables, ...)
    pages/         route-level screens
    utils/         formatting and health helpers
    __tests__/     component and utility tests
docs/              screenshots and the Code0 development log
```

### Frontend structure

```mermaid
flowchart TB
    App["App (routes)"] --> Auth["Login / Register"]
    App --> Protected["ProtectedRoute (needs JWT)"]
    Protected --> Projects["ProjectsPage -> ProjectRow"]
    Protected --> Dash["ProjectDashboardPage"]
    Dash --> Hero["Hero: verdict + RunStrip"]
    Dash --> Chart["DurationChart"]
    Dash --> WT["WorkflowTable"]
    Dash --> FT["FlakyTable"]
    Dash --> RT["RunsTable (filters + pagination)"]
    Dash --> Setup["WebhookSetup"]
    Dash -. "useFetch" .-> ApiLayer["api/index.js -> Axios client (adds JWT)"]
    Auth -. "useAuth" .-> Ctx["AuthContext (token + user)"]
```

The dashboard page fetches summary, trend, workflows, flaky and recent runs in parallel with the `useFetch` hook. Each section handles its own loading and error state.

### API

All `/api/projects/**` routes need `Authorization: Bearer <token>`. A project that belongs to someone else returns `404`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create account, returns `{ user, token }` |
| POST | `/api/auth/login` | Log in, returns `{ user, token }` |
| GET | `/api/auth/me` | Current user |
| GET / POST | `/api/projects` | List / create projects |
| GET / DELETE | `/api/projects/:id` | Project detail (includes webhook secret) / delete with its runs |
| GET | `/api/projects/:id/runs?page&limit&status&workflow&branch` | Paginated runs |
| GET | `/api/projects/:id/stats/summary?days=30` | Totals, success rate, average duration |
| GET | `/api/projects/:id/stats/duration-trend?days=30` | Per-day points for the chart |
| GET | `/api/projects/:id/stats/workflows?days=30` | Per-workflow breakdown |
| GET | `/api/projects/:id/stats/flaky?days=30` | Flaky workflows |
| GET | `/api/projects/:id/stats/branches?days=30` | Branches that have runs in the window (feeds the dropdown) |

`summary`, `duration-trend`, `workflows` and `flaky` also accept an optional `branch` (exact, case-sensitive match, max 200 characters; empty means all branches).
| POST | `/api/webhooks/github/:projectId` | GitHub webhook (HMAC signature, no JWT) |
| GET | `/api/health` | Health check |

Errors always look like `{ "error": { "message": "...", "details": [...] } }`.

## Setup

Requirements: Node.js 20+, a MongoDB Atlas cluster (or any MongoDB).

```bash
git clone <your-repo-url>
cd <repo>

# 1. Backend
cd backend
npm install
cp .env.example .env        # then edit the values (see below)

# 2. Frontend (new terminal)
cd frontend
npm install
```

`backend/.env`:

| Variable | Meaning |
| --- | --- |
| `MONGODB_URI` | Atlas connection string including the database name, e.g. `.../buildpulse` |
| `JWT_SECRET` | long random string |
| `CLIENT_URL` | frontend origin for CORS, default `http://localhost:5173` |
| `PORT` | default `5000` |
| `DEMO_EMAIL` | the shared demo account, which cannot delete projects. Default `demo@buildpulse.dev` |
| `DNS_SERVERS` | optional, e.g. `8.8.8.8,1.1.1.1`. Use it if you see `querySrv ECONNREFUSED` (local DNS blocking `mongodb+srv`). |

`frontend/.env` (all optional):

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | API origin when the API is not behind the dev proxy (production) |
| `VITE_PUBLIC_API_URL` | URL shown as the webhook payload URL (use your tunnel or deployed API URL) |
| `VITE_SHOW_DEMO`, `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | control the demo box on the login page |

In Atlas, add your IP under **Network Access**, otherwise the connection times out.

## Run

```bash
# terminal 1
cd backend && npm run dev        # API on http://localhost:5000

# terminal 2
cd frontend && npm run dev       # app on http://localhost:5173 (proxies /api to the API)
```

Load demo data (a user, one project and about 580 runs including a flaky workflow):

```bash
cd backend && npm run seed
# login: demo@buildpulse.dev / Demo@1234
```

The seeded runs are generated relative to the current date, so run the seed again if you come back after a few weeks.

### Connect a real GitHub repository

1. Create a project in the app and click **Connect GitHub** on its dashboard.
2. Locally, expose the API with a tunnel (for example `ngrok http 5000`) and put that URL in `frontend/.env` as `VITE_PUBLIC_API_URL`. If the API is deployed, use its URL.
3. GitHub repo -> Settings -> Webhooks -> Add webhook: Payload URL and Secret from the app, content type `application/json`, event **Workflow runs** only.
4. Run a workflow. When it finishes, the run appears on the dashboard. This repository includes `.github/workflows/ci.yml`, so BuildPulse can track its own CI.

### Try it without GitHub

```bash
cd backend
npm run webhook:test -- <projectId> <secret> <owner/repo> failure 1 sha123
npm run webhook:test -- <projectId> <secret> <owner/repo> success 2 sha123   # same commit, re-run passed -> flaky
```

## Deploy

- **API (Render, free tier):** New > Blueprint, point it at this repo (`render.yaml`). Set `MONGODB_URI` and `CLIENT_URL` (the frontend URL). In Atlas > Network Access allow `0.0.0.0/0`, because Render IPs change.
- **Frontend (Vercel or Netlify):** root directory `frontend`, build `npm run build`, output `dist`. Set `VITE_API_URL` and `VITE_PUBLIC_API_URL` to the API URL. `vercel.json` and `public/_redirects` make page refreshes work.
- Seed the demo account once against the production database: `cd backend && npm run seed`.

## Tests

```bash
cd backend && npm test      # 114 tests: signature, payload parsing, auth, projects, webhooks, stats, branch filter
cd frontend && npm test     # 17 tests: formatters, health helpers, components, login form
```

Backend tests run against an in-memory MongoDB (downloaded on the first run), so they never touch Atlas. GitHub Actions runs both suites and the frontend build on every push.

What the backend tests cover: HMAC verification (valid, wrong secret, tampered body, bad header), payload parsing, auth flows and validation, project ownership isolation (another user gets 404), the demo account's delete protection, webhook idempotency and re-run attempts, ignored events, repository mismatch, pagination and filters, success-rate and duration maths (cancelled runs excluded), the day window, and flaky detection (including "always failing is not flaky").

## Known limitations

- Flakiness is detected at **workflow** level, not job or test level. A workflow that was re-run (same run, new attempt) and flipped result is the only signal used.
- Runs that were in progress are not stored; only `completed` events are. Runs that finished before the webhook was added are not imported.
- The webhook secret is stored in plain text, because the server needs it to recompute the HMAC. Encrypting it at rest would be the next step.
- The webhook route is rate limited per client IP (300 requests / 15 minutes). GitHub sends from a small set of shared IPs, so keying the limit by project id would be more accurate.
- No pagination on the projects list, no password reset, no email verification.
- The dashboard refreshes on demand (Refresh button), not in real time.
- Only GitHub Actions is supported.
- The JS bundle is about 790 kB (Recharts); route-level code splitting would reduce it.

## AI development experience (Code0)

See [docs/CODE0_LOG.md](docs/CODE0_LOG.md) for the documented Code0 activities: what was asked, how it helped, what I verified myself, and the outcome.
