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

const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000);

// Insert runs directly so the tests do not depend on the webhook path.
let nextId = 1;
function addRun({ workflowName = 'CI', status = 'success', sha = 'sha1', attempt = 1, durationSec = 60, hours = 1, id, branch }) {
  const startedAt = hoursAgo(hours);
  return Run.create({
    project: project._id,
    runId: id ?? nextId++,
    runAttempt: attempt,
    workflowName,
    branch, // undefined -> the schema default, an empty branch
    commitSha: sha,
    status,
    conclusion: status,
    startedAt,
    completedAt: new Date(startedAt.getTime() + durationSec * 1000),
    durationSec,
  });
}

const get = (path) => request(app).get(`/api/projects/${project._id}/stats/${path}`).set(authed(token));

describe('GET stats/summary', () => {
  it('returns zeros and null rate when there are no runs', async () => {
    const res = await get('summary');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalRuns: 0, successRate: null, avgDurationSec: null });
  });

  it('computes success rate and average duration, ignoring cancelled runs', async () => {
    await addRun({ status: 'success', durationSec: 100 });
    await addRun({ status: 'success', durationSec: 200 });
    await addRun({ status: 'success', durationSec: 300 });
    await addRun({ status: 'failure', durationSec: 400 });
    await addRun({ status: 'cancelled', durationSec: 9999 });

    const res = await get('summary');
    expect(res.body.totalRuns).toBe(5);
    expect(res.body.cancelled).toBe(1);
    expect(res.body.successRate).toBe(75); // 3 / (3 + 1)
    expect(res.body.avgDurationSec).toBe(250); // (100+200+300+400)/4, cancelled excluded
  });

  it('respects the days window', async () => {
    await addRun({ hours: 1 });
    await addRun({ hours: 24 * 10 }); // 10 days old
    expect((await get('summary?days=7')).body.totalRuns).toBe(1);
    expect((await get('summary?days=30')).body.totalRuns).toBe(2);
  });

  it('returns an "other" count so success + failure + cancelled + other equals totalRuns', async () => {
    await addRun({ status: 'success' });
    await addRun({ status: 'failure' });
    await addRun({ status: 'cancelled' });
    await addRun({ status: 'other' });
    await addRun({ status: 'other' });

    const { body } = await get('summary');
    expect(body.other).toBe(2);
    expect(body.success + body.failure + body.cancelled + body.other).toBe(body.totalRuns);
  });

  it('reports other: 0 when there are no runs', async () => {
    expect((await get('summary')).body.other).toBe(0);
  });

  it('rejects an invalid days value', async () => {
    expect((await get('summary?days=0')).status).toBe(400);
    expect((await get('summary?days=abc')).status).toBe(400);
  });

  it('accepts days=365 (the maximum): includes a 300-day-old run, excludes a 400-day-old one', async () => {
    await addRun({ hours: 1 });
    await addRun({ hours: 24 * 300 });
    await addRun({ hours: 24 * 400 });

    const res = await get('summary?days=365');
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(365);
    expect(res.body.totalRuns).toBe(2);
  });

  it('rejects days just above the maximum', async () => {
    expect((await get('summary?days=366')).status).toBe(400);
  });
});

describe('GET stats/workflows', () => {
  it('breaks stats down per workflow, worst success rate first', async () => {
    await addRun({ workflowName: 'CI', status: 'success' });
    await addRun({ workflowName: 'CI', status: 'success' });
    await addRun({ workflowName: 'Deploy', status: 'failure' });
    await addRun({ workflowName: 'Deploy', status: 'success' });

    const { workflows } = (await get('workflows')).body;
    expect(workflows.map((w) => w.workflow)).toEqual(['Deploy', 'CI']);
    expect(workflows[0].successRate).toBe(50);
    expect(workflows[1].successRate).toBe(100);
  });

  it('merges runs of the same workflow name across different commits into one row', async () => {
    await addRun({ workflowName: 'CI', sha: 'commitA', status: 'success' });
    await addRun({ workflowName: 'CI', sha: 'commitB', status: 'failure' });

    const { workflows } = (await get('workflows')).body;
    expect(workflows).toHaveLength(1);
    expect(workflows[0]).toMatchObject({ workflow: 'CI', runs: 2, successRate: 50 });
  });
});

describe('GET stats/duration-trend', () => {
  it('groups finished runs by day', async () => {
    await addRun({ hours: 1, durationSec: 100 });
    await addRun({ hours: 2, durationSec: 300 });
    await addRun({ hours: 24 * 3, durationSec: 50 });

    const { points } = (await get('duration-trend')).body;
    expect(points.length).toBeGreaterThanOrEqual(2);
    const total = points.reduce((sum, p) => sum + p.runs, 0);
    expect(total).toBe(3);
    // sorted ascending by date
    const dates = points.map((p) => p.date);
    expect([...dates].sort()).toEqual(dates);
  });
});

describe('GET stats/flaky', () => {
  it('flags a workflow that both failed and passed on the same commit', async () => {
    // Flaky: attempt 1 failed, attempt 2 passed, same commit
    await addRun({ workflowName: 'CI', sha: 'flaky1', status: 'failure', attempt: 1, id: 100 });
    await addRun({ workflowName: 'CI', sha: 'flaky1', status: 'success', attempt: 2, id: 100 });
    // Healthy commits
    await addRun({ workflowName: 'CI', sha: 'ok1', status: 'success' });
    await addRun({ workflowName: 'CI', sha: 'ok2', status: 'success' });
    // Consistently failing is broken, NOT flaky
    await addRun({ workflowName: 'Lint', sha: 'bad1', status: 'failure', attempt: 1, id: 200 });
    await addRun({ workflowName: 'Lint', sha: 'bad1', status: 'failure', attempt: 2, id: 200 });

    const { flaky } = (await get('flaky')).body;
    expect(flaky).toHaveLength(1);
    expect(flaky[0]).toMatchObject({
      workflow: 'CI',
      flakyCommits: 1,
      totalCommits: 3,
      exampleCommits: ['flaky1'],
    });
    expect(flaky[0].flakyRate).toBeCloseTo(33.3, 1);
  });

  it('does not call a workflow flaky when it passes on one commit and fails on another', async () => {
    // Same workflow name, different commits, one outcome each: that is a real regression, not flakiness.
    await addRun({ workflowName: 'CI', sha: 'commitA', status: 'success' });
    await addRun({ workflowName: 'CI', sha: 'commitB', status: 'failure' });
    expect((await get('flaky')).body.flaky).toEqual([]);
  });

  it('groups several flaky commits of the same workflow name into one entry', async () => {
    await addRun({ workflowName: 'CI', sha: 'commitA', status: 'failure', attempt: 1, id: 300 });
    await addRun({ workflowName: 'CI', sha: 'commitA', status: 'success', attempt: 2, id: 300, hours: 5 });
    await addRun({ workflowName: 'CI', sha: 'commitB', status: 'failure', attempt: 1, id: 301 });
    await addRun({ workflowName: 'CI', sha: 'commitB', status: 'success', attempt: 2, id: 301, hours: 2 });
    await addRun({ workflowName: 'CI', sha: 'commitC', status: 'success' });

    const { flaky } = (await get('flaky')).body;
    expect(flaky).toHaveLength(1);
    expect(flaky[0]).toMatchObject({ workflow: 'CI', flakyCommits: 2, totalCommits: 3 });
    expect([...flaky[0].exampleCommits].sort()).toEqual(['commitA', 'commitB']);
  });

  it('keeps a same-named flaky commit separate from another workflow on the same commit', async () => {
    // Failure is in "CI", success is in "Lint": different workflows, so neither is flaky.
    await addRun({ workflowName: 'CI', sha: 'shared', status: 'failure' });
    await addRun({ workflowName: 'Lint', sha: 'shared', status: 'success' });
    expect((await get('flaky')).body.flaky).toEqual([]);
  });

  it('does not count two different runs of the same commit as a re-run', async () => {
    // e.g. a pull_request run failed and a later push run on the same sha passed: different runIds.
    await addRun({ workflowName: 'CI', sha: 'same', status: 'failure', id: 400 });
    await addRun({ workflowName: 'CI', sha: 'same', status: 'success', id: 401 });
    expect((await get('flaky')).body.flaky).toEqual([]);
  });

  it('counts a commit once even when several of its runs were re-run, so flaky never exceeds total', async () => {
    await addRun({ workflowName: 'CI', sha: 'busy', status: 'failure', attempt: 1, id: 500 });
    await addRun({ workflowName: 'CI', sha: 'busy', status: 'success', attempt: 2, id: 500 });
    await addRun({ workflowName: 'CI', sha: 'busy', status: 'failure', attempt: 1, id: 501 });
    await addRun({ workflowName: 'CI', sha: 'busy', status: 'success', attempt: 2, id: 501 });
    await addRun({ workflowName: 'CI', sha: 'calm', status: 'success', id: 502 });

    const { flaky } = (await get('flaky')).body;
    expect(flaky).toHaveLength(1);
    expect(flaky[0]).toMatchObject({
      workflow: 'CI',
      flakyCommits: 1,
      totalCommits: 2,
      exampleCommits: ['busy'],
    });
    expect(flaky[0].flakyCommits).toBeLessThanOrEqual(flaky[0].totalCommits);
    expect(flaky[0].flakyRate).toBe(50);
  });

  it('returns an empty list when nothing is flaky', async () => {
    await addRun({ sha: 'x', status: 'success' });
    expect((await get('flaky')).body.flaky).toEqual([]);
  });
});

describe('branch filter', () => {
  const branchQuery = (name) => `branch=${encodeURIComponent(name)}`;

  // main: 2 passed, 1 failed (CI). feature/cart: 1 failed (Deploy), plus one flaky CI commit.
  async function seedTwoBranches() {
    await addRun({ branch: 'main', workflowName: 'CI', status: 'success', durationSec: 100, sha: 'm1' });
    await addRun({ branch: 'main', workflowName: 'CI', status: 'success', durationSec: 200, sha: 'm2' });
    await addRun({ branch: 'main', workflowName: 'CI', status: 'failure', durationSec: 300, sha: 'm3' });
    await addRun({ branch: 'feature/cart', workflowName: 'Deploy', status: 'failure', durationSec: 1000, sha: 'f1' });
    await addRun({ branch: 'feature/cart', workflowName: 'CI', status: 'failure', attempt: 1, id: 900, sha: 'f2' });
    await addRun({ branch: 'feature/cart', workflowName: 'CI', status: 'success', attempt: 2, id: 900, sha: 'f2' });
  }

  it('summary counts only the requested branch', async () => {
    await seedTwoBranches();

    const main = (await get(`summary?${branchQuery('main')}`)).body;
    expect(main).toMatchObject({ totalRuns: 3, success: 2, failure: 1, avgDurationSec: 200 });
    expect(main.successRate).toBeCloseTo(66.7, 1);

    const feature = (await get(`summary?${branchQuery('feature/cart')}`)).body;
    expect(feature).toMatchObject({ totalRuns: 3, success: 1, failure: 2 });
  });

  it('without a branch every branch is counted, and an empty branch= means the same', async () => {
    await seedTwoBranches();
    expect((await get('summary')).body.totalRuns).toBe(6);
    expect((await get('summary?branch=')).body.totalRuns).toBe(6);
    expect((await get('summary?branch=%20%20')).body.totalRuns).toBe(6);
  });

  it('an unknown branch gives zeros and empty lists, not an error', async () => {
    await seedTwoBranches();
    const q = branchQuery('does-not-exist');

    const summary = await get(`summary?${q}`);
    expect(summary.status).toBe(200);
    expect(summary.body).toMatchObject({ totalRuns: 0, successRate: null, avgDurationSec: null });
    expect((await get(`duration-trend?${q}`)).body.points).toEqual([]);
    expect((await get(`workflows?${q}`)).body.workflows).toEqual([]);
    expect((await get(`flaky?${q}`)).body.flaky).toEqual([]);
  });

  it('matches the branch name exactly (case-sensitive, no partial match)', async () => {
    await seedTwoBranches();
    expect((await get(`summary?${branchQuery('Main')}`)).body.totalRuns).toBe(0);
    expect((await get(`summary?${branchQuery('feature')}`)).body.totalRuns).toBe(0);
  });

  it('duration-trend only includes the requested branch', async () => {
    await seedTwoBranches();
    const { points } = (await get(`duration-trend?${branchQuery('main')}`)).body;
    expect(points.reduce((sum, p) => sum + p.runs, 0)).toBe(3);
    const all = (await get('duration-trend')).body.points;
    expect(all.reduce((sum, p) => sum + p.runs, 0)).toBe(6);
  });

  it('workflows only lists workflows that ran on the requested branch', async () => {
    await seedTwoBranches();
    const main = (await get(`workflows?${branchQuery('main')}`)).body.workflows;
    expect(main.map((w) => w.workflow)).toEqual(['CI']);
    expect(main[0].runs).toBe(3);

    const feature = (await get(`workflows?${branchQuery('feature/cart')}`)).body.workflows;
    expect(feature.map((w) => w.workflow).sort()).toEqual(['CI', 'Deploy']);
  });

  it('flaky only reports re-runs that happened on the requested branch', async () => {
    await seedTwoBranches();
    const onFeature = (await get(`flaky?${branchQuery('feature/cart')}`)).body.flaky;
    expect(onFeature).toHaveLength(1);
    expect(onFeature[0]).toMatchObject({ workflow: 'CI', flakyCommits: 1, totalCommits: 1, exampleCommits: ['f2'] });

    expect((await get(`flaky?${branchQuery('main')}`)).body.flaky).toEqual([]);
  });

  it('flaky percentages use only the branch, so flakyCommits never exceeds totalCommits', async () => {
    await seedTwoBranches();
    // A busy main branch must not dilute the feature branch percentage.
    for (let i = 0; i < 5; i++) await addRun({ branch: 'main', workflowName: 'CI', sha: `busy${i}` });

    const { flaky } = (await get(`flaky?${branchQuery('feature/cart')}`)).body;
    expect(flaky[0].flakyRate).toBe(100);
    expect(flaky[0].flakyCommits).toBeLessThanOrEqual(flaky[0].totalCommits);
  });

  it('works together with days', async () => {
    await addRun({ branch: 'main', hours: 1 });
    await addRun({ branch: 'main', hours: 24 * 10 });
    expect((await get(`summary?days=7&${branchQuery('main')}`)).body.totalRuns).toBe(1);
    expect((await get(`summary?days=30&${branchQuery('main')}`)).body.totalRuns).toBe(2);
  });

  it('rejects a branch name longer than 200 characters, accepts exactly 200', async () => {
    expect((await get(`summary?branch=${'a'.repeat(201)}`)).status).toBe(400);
    expect((await get(`summary?branch=${'a'.repeat(200)}`)).status).toBe(200);
  });
});

describe('GET stats/branches', () => {
  it('lists distinct branches, sorted, without the empty branch', async () => {
    await addRun({ branch: 'main' });
    await addRun({ branch: 'main' });
    await addRun({ branch: 'feature/login' });
    await addRun({ branch: 'develop' });
    await addRun({}); // no branch recorded

    const res = await get('branches');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ days: 30, branches: ['develop', 'feature/login', 'main'] });
  });

  it('returns an empty list when there are no runs', async () => {
    expect((await get('branches')).body.branches).toEqual([]);
  });

  it('only lists branches with runs inside the days window', async () => {
    await addRun({ branch: 'main', hours: 1 });
    await addRun({ branch: 'old-branch', hours: 24 * 20 });
    expect((await get('branches?days=7')).body.branches).toEqual(['main']);
    expect((await get('branches?days=30')).body.branches).toEqual(['main', 'old-branch']);
  });

  it('ignores a branch query parameter, because it lists all branches', async () => {
    await addRun({ branch: 'main' });
    await addRun({ branch: 'develop' });
    expect((await get('branches?branch=main')).body.branches).toEqual(['develop', 'main']);
  });

  it('rejects an invalid days value', async () => {
    expect((await get('branches?days=0')).status).toBe(400);
    expect((await get('branches?days=366')).status).toBe(400);
  });

  it("does not leak another project's branches", async () => {
    const other = await createProject(token, { name: 'Other', repoFullName: 'acme/other' });
    await Run.create({
      project: other._id,
      runId: 7777,
      runAttempt: 1,
      workflowName: 'CI',
      branch: 'secret-branch',
      commitSha: 'zzz',
      status: 'success',
      startedAt: new Date(),
      completedAt: new Date(),
      durationSec: 10,
    });
    await addRun({ branch: 'main' });
    expect((await get('branches')).body.branches).toEqual(['main']);
  });

  it("is not readable by another user (404) or without a token (401)", async () => {
    const bob = await registerUser({ email: 'bob@example.com' });
    const url = `/api/projects/${project._id}/stats/branches`;
    expect((await request(app).get(url).set(authed(bob.token))).status).toBe(404);
    expect((await request(app).get(url)).status).toBe(401);
  });
});

describe('stats isolation', () => {
  it("does not leak another project's runs", async () => {
    const other = await createProject(token, { name: 'Other', repoFullName: 'acme/other' });
    await Run.create({
      project: other._id,
      runId: 9999,
      runAttempt: 1,
      workflowName: 'CI',
      commitSha: 'zzz',
      status: 'success',
      startedAt: new Date(),
      completedAt: new Date(),
      durationSec: 10,
    });
    expect((await get('summary')).body.totalRuns).toBe(0);
  });
});
