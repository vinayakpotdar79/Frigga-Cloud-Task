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
} from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('projects', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/projects')).status).toBe(401);
  });

  it('creates a project and returns a webhook secret once on create and on detail', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post('/api/projects')
      .set(authed(token))
      .send({ name: 'Web', repoFullName: 'acme/web' });
    expect(res.status).toBe(201);
    expect(res.body.project.webhookSecret).toHaveLength(48);

    const list = await request(app).get('/api/projects').set(authed(token));
    expect(list.body.projects).toHaveLength(1);
    // The list must NOT expose secrets.
    expect(list.body.projects[0].webhookSecret).toBeUndefined();

    const detail = await request(app)
      .get(`/api/projects/${res.body.project._id}`)
      .set(authed(token));
    expect(detail.body.project.webhookSecret).toBe(res.body.project.webhookSecret);
  });

  it('validates the repo format', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post('/api/projects')
      .set(authed(token))
      .send({ name: 'Web', repoFullName: 'not-a-repo' });
    expect(res.status).toBe(400);
  });

  it('rejects tracking the same repo twice', async () => {
    const { token } = await registerUser();
    await createProject(token);
    const res = await request(app)
      .post('/api/projects')
      .set(authed(token))
      .send({ name: 'Again', repoFullName: 'acme/web' });
    expect(res.status).toBe(409);
  });

  it("hides another user's project (404, not 403)", async () => {
    const alice = await registerUser({ email: 'alice@example.com' });
    const bob = await registerUser({ email: 'bob@example.com' });
    const project = await createProject(alice.token);

    const res = await request(app).get(`/api/projects/${project._id}`).set(authed(bob.token));
    expect(res.status).toBe(404);
    const runs = await request(app)
      .get(`/api/projects/${project._id}/runs`)
      .set(authed(bob.token));
    expect(runs.status).toBe(404);
  });

  it('returns 404 for a malformed project id', async () => {
    const { token } = await registerUser();
    const res = await request(app).get('/api/projects/not-an-id').set(authed(token));
    expect(res.status).toBe(404);
  });

  it('deletes a project', async () => {
    const { token } = await registerUser();
    const project = await createProject(token);
    const del = await request(app).delete(`/api/projects/${project._id}`).set(authed(token));
    expect(del.status).toBe(204);
    const list = await request(app).get('/api/projects').set(authed(token));
    expect(list.body.projects).toHaveLength(0);
  });
});

describe('demo account', () => {
  it('cannot delete projects (shared public account)', async () => {
    const { token } = await registerUser({ email: 'demo@buildpulse.dev' });
    const project = await createProject(token);
    const res = await request(app).delete(`/api/projects/${project._id}`).set(authed(token));
    expect(res.status).toBe(403);
    const list = await request(app).get('/api/projects').set(authed(token));
    expect(list.body.projects).toHaveLength(1);
  });

  it('never gets the webhook secret back on the detail route', async () => {
    const { token } = await registerUser({ email: 'demo@buildpulse.dev' });
    const project = await createProject(token);
    const res = await request(app).get(`/api/projects/${project._id}`).set(authed(token));
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe('Demo');
    expect(res.body.project.webhookSecret).toBeUndefined();
  });
});
