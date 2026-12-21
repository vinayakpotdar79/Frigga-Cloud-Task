import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { computeSignature } from '../src/modules/webhooks/signature.js';

let mongod;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // Build unique indexes before tests rely on them.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongod.stop();
}

export async function clearDb() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
}

export const app = createApp();

export async function registerUser(overrides = {}) {
  const body = { name: 'Test User', email: 'test@example.com', password: 'Password123', ...overrides };
  const res = await request(app).post('/api/auth/register').send(body);
  return { token: res.body.token, user: res.body.user, res };
}

export const authed = (token) => ({ Authorization: `Bearer ${token}` });

export async function createProject(token, overrides = {}) {
  const body = { name: 'Demo', repoFullName: 'acme/web', ...overrides };
  const res = await request(app).post('/api/projects').set(authed(token)).send(body);
  return res.body.project;
}

// Build a GitHub-like workflow_run payload.
export function workflowRunPayload(overrides = {}) {
  const { repo = 'acme/web', action = 'completed', ...run } = overrides;
  return {
    action,
    repository: { full_name: repo },
    workflow_run: {
      id: 1001,
      run_attempt: 1,
      name: 'CI',
      head_branch: 'main',
      head_sha: 'abc123',
      event: 'push',
      conclusion: 'success',
      run_started_at: '2026-01-10T10:00:00Z',
      updated_at: '2026-01-10T10:02:30Z',
      html_url: 'https://github.com/acme/web/actions/runs/1001',
      actor: { login: 'octocat' },
      ...run,
    },
  };
}

// Send a correctly signed webhook, like GitHub would.
export function sendWebhook(project, payload, { event = 'workflow_run', secret } = {}) {
  const raw = JSON.stringify(payload);
  return request(app)
    .post(`/api/webhooks/github/${project._id}`)
    .set('Content-Type', 'application/json')
    .set('X-GitHub-Event', event)
    .set('X-Hub-Signature-256', computeSignature(raw, secret ?? project.webhookSecret))
    .send(raw);
}
