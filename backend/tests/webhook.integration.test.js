import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import {
  app,
  startDb,
  stopDb,
  clearDb,
  registerUser,
  authed,
  createProject,
  sendWebhook,
  workflowRunPayload,
} from './helpers.js';
import { createApp } from '../src/app.js';
import { Run } from '../src/modules/runs/run.model.js';

let token;
let project;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  ({ token } = await registerUser());
  project = await createProject(token);
});

describe('POST /api/webhooks/github/:projectId', () => {
  it('stores a completed run', async () => {
    const res = await sendWebhook(project, workflowRunPayload());
    expect(res.status).toBe(201);

    const run = await Run.findOne({ project: project._id });
    expect(run.status).toBe('success');
    expect(run.durationSec).toBe(150);
  });

  it('rejects a bad signature with 401 and stores nothing', async () => {
    const res = await sendWebhook(project, workflowRunPayload(), { secret: 'wrong' });
    expect(res.status).toBe(401);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('is idempotent: delivering the same run twice stores one document', async () => {
    await sendWebhook(project, workflowRunPayload());
    await sendWebhook(project, workflowRunPayload());
    expect(await Run.countDocuments()).toBe(1);
  });

  it('keeps re-run attempts as separate documents', async () => {
    await sendWebhook(project, workflowRunPayload({ conclusion: 'failure', run_attempt: 1 }));
    await sendWebhook(project, workflowRunPayload({ conclusion: 'success', run_attempt: 2 }));
    expect(await Run.countDocuments()).toBe(2);
  });

  it('answers ping events', async () => {
    const res = await sendWebhook(project, { zen: 'hi' }, { event: 'ping' });
    expect(res.status).toBe(200);
  });

  it('ignores other events and non-completed actions with 202', async () => {
    const push = await sendWebhook(project, { ref: 'main' }, { event: 'push' });
    expect(push.status).toBe(202);
    const requested = await sendWebhook(project, workflowRunPayload({ action: 'requested' }));
    expect(requested.status).toBe(202);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('rejects a payload from a different repository', async () => {
    const res = await sendWebhook(project, workflowRunPayload({ repo: 'evil/other' }));
    expect(res.status).toBe(400);
  });

  it('rejects a signed payload with a non-integer run_attempt (400) and stores nothing', async () => {
    const res = await sendWebhook(project, workflowRunPayload({ run_attempt: { $gt: 0 } }));
    expect(res.status).toBe(400);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('answers 400, not 500, for a signed payload with a non-string head_branch', async () => {
    const res = await sendWebhook(project, workflowRunPayload({ head_branch: { a: 1 } }));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/head_branch/);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('rejects a run that claims to have started in the far future (400) and stores nothing', async () => {
    const res = await sendWebhook(
      project,
      workflowRunPayload({ run_started_at: '2999-01-01T00:00:00Z', updated_at: '2999-01-01T00:01:00Z' })
    );
    expect(res.status).toBe(400);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('rejects a signed payload with no head_sha (400) and stores nothing', async () => {
    // JSON.stringify drops an undefined key, so head_sha is truly absent from the signed body.
    const res = await sendWebhook(project, workflowRunPayload({ head_sha: undefined }));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/valid workflow_run/);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('returns an empty page, not an error, for a page far beyond the last one', async () => {
    await sendWebhook(project, workflowRunPayload({ id: 1, head_sha: 'a' }));
    await sendWebhook(project, workflowRunPayload({ id: 2, head_sha: 'b' }));

    const res = await request(app)
      .get(`/api/projects/${project._id}/runs?limit=1&page=9999`)
      .set(authed(token));
    expect(res.status).toBe(200);
    expect(res.body.runs).toEqual([]);
    expect(res.body).toMatchObject({ page: 9999, limit: 1, total: 2, totalPages: 2 });
  });

  it('rejects page=0 and a limit above 100', async () => {
    const base = `/api/projects/${project._id}/runs`;
    expect((await request(app).get(`${base}?page=0`).set(authed(token))).status).toBe(400);
    expect((await request(app).get(`${base}?limit=101`).set(authed(token))).status).toBe(400);
  });

  it('rate limits the webhook route per client IP, using X-Forwarded-For behind the proxy', async () => {
    const limited = createApp({ webhookLimit: 2 });
    const hit = (ip) =>
      request(limited)
        .post('/api/webhooks/github/64b000000000000000000000')
        .set('X-Forwarded-For', ip)
        .set('X-GitHub-Event', 'ping')
        .send({});

    expect((await hit('203.0.113.1')).status).toBe(404);
    expect((await hit('203.0.113.1')).status).toBe(404);
    const blocked = await hit('203.0.113.1');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/Too many webhook requests/);
    // A different client IP has its own bucket, proving trust proxy is in effect.
    expect((await hit('203.0.113.2')).status).toBe(404);
  });

  it('returns 404 for an unknown project id', async () => {
    const res = await request(app)
      .post('/api/webhooks/github/64b000000000000000000000')
      .set('X-GitHub-Event', 'ping')
      .send({});
    expect(res.status).toBe(404);
  });

  it('shows ingested runs through the runs API with filters and pagination', async () => {
    await sendWebhook(project, workflowRunPayload({ id: 1, head_sha: 'a' }));
    await sendWebhook(project, workflowRunPayload({ id: 2, head_sha: 'b', conclusion: 'failure' }));
    await sendWebhook(project, workflowRunPayload({ id: 3, head_sha: 'c' }));

    const all = await request(app)
      .get(`/api/projects/${project._id}/runs?limit=2`)
      .set(authed(token));
    expect(all.body.runs).toHaveLength(2);
    expect(all.body.total).toBe(3);
    expect(all.body.totalPages).toBe(2);

    const failed = await request(app)
      .get(`/api/projects/${project._id}/runs?status=failure`)
      .set(authed(token));
    expect(failed.body.runs).toHaveLength(1);

    const bad = await request(app)
      .get(`/api/projects/${project._id}/runs?status=banana`)
      .set(authed(token));
    expect(bad.status).toBe(400);
  });
});
