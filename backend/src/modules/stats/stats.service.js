import { Run } from '../runs/run.model.js';

// Definitions used everywhere (documented in the README):
//  - "finished" runs = success or failure. Cancelled/other runs say nothing about health.
//  - success rate    = success / (success + failure) * 100
//  - avg duration    = mean durationSec of finished runs
const FINISHED = ['success', 'failure'];

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const round = (n, digits = 1) => (n == null ? null : Number(n.toFixed(digits)));
const rate = (success, failure) => {
  const finished = success + failure;
  return finished === 0 ? null : round((success / finished) * 100);
};

// The one place the filter is built: this project, inside the day window, and optionally on a
// single branch (exact, case-sensitive match, like the runs API). No branch = every branch.
const matchRuns = (projectId, days, branch, extra = {}) => ({
  project: projectId,
  ...extra,
  startedAt: { $gte: daysAgo(days) },
  ...(branch ? { branch } : {}),
});

// Distinct branches that have runs in the window, for the dashboard dropdown.
export async function getBranches(projectId, days) {
  const rows = await Run.aggregate([
    { $match: matchRuns(projectId, days) },
    { $group: { _id: '$branch' } },
  ]);
  return rows
    .map((r) => r._id)
    .filter(Boolean) // runs with no branch recorded
    .sort((a, b) => a.localeCompare(b));
}

export async function getSummary(projectId, days, branch) {
  const [row] = await Run.aggregate([
    { $match: matchRuns(projectId, days, branch) },
    {
      $group: {
        _id: null,
        totalRuns: { $sum: 1 },
        success: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
        failure: { $sum: { $cond: [{ $eq: ['$status', 'failure'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        // $avg ignores null, so non-finished runs drop out of the average.
        avgDurationSec: {
          $avg: { $cond: [{ $in: ['$status', FINISHED] }, '$durationSec', null] },
        },
      },
    },
  ]);

  const r = row || { totalRuns: 0, success: 0, failure: 0, cancelled: 0, avgDurationSec: null };
  return {
    days,
    totalRuns: r.totalRuns,
    success: r.success,
    failure: r.failure,
    cancelled: r.cancelled,
    // Skipped, neutral, stale... so success + failure + cancelled + other === totalRuns.
    other: r.totalRuns - r.success - r.failure - r.cancelled,
    successRate: rate(r.success, r.failure),
    avgDurationSec: round(r.avgDurationSec, 0),
  };
}

// One point per day: used for the trend chart.
export async function getDurationTrend(projectId, days, branch) {
  const rows = await Run.aggregate([
    { $match: matchRuns(projectId, days, branch, { status: { $in: FINISHED } }) },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } },
        runs: { $sum: 1 },
        success: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
        failure: { $sum: { $cond: [{ $eq: ['$status', 'failure'] }, 1, 0] } },
        avgDurationSec: { $avg: '$durationSec' },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((r) => ({
    date: r._id,
    runs: r.runs,
    success: r.success,
    failure: r.failure,
    avgDurationSec: round(r.avgDurationSec, 0),
  }));
}

// Per-workflow breakdown, worst success rate first.
export async function getWorkflowStats(projectId, days, branch) {
  const rows = await Run.aggregate([
    { $match: matchRuns(projectId, days, branch, { status: { $in: FINISHED } }) },
    {
      $group: {
        _id: '$workflowName',
        runs: { $sum: 1 },
        success: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
        failure: { $sum: { $cond: [{ $eq: ['$status', 'failure'] }, 1, 0] } },
        avgDurationSec: { $avg: '$durationSec' },
        lastRunAt: { $max: '$startedAt' },
      },
    },
  ]);

  return rows
    .map((r) => ({
      workflow: r._id,
      runs: r.runs,
      success: r.success,
      failure: r.failure,
      successRate: rate(r.success, r.failure),
      avgDurationSec: round(r.avgDurationSec, 0),
      lastRunAt: r.lastRunAt,
    }))
    .sort((a, b) => a.successRate - b.successRate);
}

// Flaky = attempts of the SAME run (same runId) of a workflow on a commit have BOTH a success and
// a failure: someone re-ran it and it passed with no code change. Two different runs of the same
// commit (e.g. a pull_request run and a push run) are not a re-run, so they do not count.
export async function getFlakyWorkflows(projectId, days, branch) {
  const finishedMatch = matchRuns(projectId, days, branch, { status: { $in: FINISHED } });
  const rows = await Run.aggregate([
    { $match: finishedMatch },
    {
      $group: {
        _id: { workflow: '$workflowName', sha: '$commitSha', runId: '$runId' },
        outcomes: { $addToSet: '$status' },
        lastRunAt: { $max: '$startedAt' },
      },
    },
    { $match: { outcomes: { $all: FINISHED } } },
    // Several flaky runs on one commit still make it ONE flaky commit, so flakyCommits can never
    // exceed totalCommits (which also counts distinct commits).
    {
      $group: {
        _id: { workflow: '$_id.workflow', sha: '$_id.sha' },
        lastRunAt: { $max: '$lastRunAt' },
      },
    },
    { $sort: { lastRunAt: -1 } },
    {
      $group: {
        _id: '$_id.workflow',
        flakyCommits: { $sum: 1 },
        exampleCommits: { $push: '$_id.sha' },
        lastSeenAt: { $max: '$lastRunAt' },
      },
    },
    { $sort: { flakyCommits: -1, lastSeenAt: -1 } },
  ]);

  // Total commits per workflow, so we can show a flaky percentage.
  const totals = await Run.aggregate([
    { $match: finishedMatch },
    { $group: { _id: { workflow: '$workflowName', sha: '$commitSha' } } },
    { $group: { _id: '$_id.workflow', commits: { $sum: 1 } } },
  ]);
  const totalByWorkflow = new Map(totals.map((t) => [t._id, t.commits]));

  return rows.map((r) => {
    const commits = totalByWorkflow.get(r._id) || r.flakyCommits;
    return {
      workflow: r._id,
      flakyCommits: r.flakyCommits,
      totalCommits: commits,
      flakyRate: round((r.flakyCommits / commits) * 100),
      exampleCommits: r.exampleCommits.slice(0, 3),
      lastSeenAt: r.lastSeenAt,
    };
  });
}
