import { ApiError } from '../../utils/ApiError.js';

// Map GitHub's many conclusions to the four we report on.
export function normaliseStatus(conclusion) {
  switch (conclusion) {
    case 'success':
      return 'success';
    case 'failure':
    case 'timed_out':
    case 'startup_failure':
      return 'failure';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'other'; // skipped, neutral, stale, action_required, ...
  }
}

// Turn a GitHub "workflow_run" webhook payload into the fields we store.
// Pure function (no DB, no HTTP), so it is easy to unit test.
export function parseWorkflowRun(payload) {
  const run = payload?.workflow_run;
  if (!run || typeof run.id !== 'number' || !run.head_sha || !run.name) {
    throw ApiError.badRequest('Payload is not a valid workflow_run event');
  }

  const startedAt = new Date(run.run_started_at || run.created_at);
  const completedAt = new Date(run.updated_at);
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(completedAt.getTime())) {
    throw ApiError.badRequest('Payload has invalid timestamps');
  }

  const durationSec = Math.max(0, Math.round((completedAt - startedAt) / 1000));

  return {
    runId: run.id,
    runAttempt: run.run_attempt || 1,
    workflowName: run.name,
    branch: run.head_branch || '',
    commitSha: run.head_sha,
    event: run.event || '',
    actor: run.actor?.login || '',
    conclusion: run.conclusion || '',
    status: normaliseStatus(run.conclusion),
    startedAt,
    completedAt,
    durationSec,
    htmlUrl: run.html_url || '',
  };
}
