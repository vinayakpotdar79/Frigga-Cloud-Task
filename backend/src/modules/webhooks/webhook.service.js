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
  if (
    !run ||
    !Number.isInteger(run.id) ||
    typeof run.head_sha !== 'string' ||
    !run.head_sha ||
    typeof run.name !== 'string' ||
    !run.name
  ) {
    throw ApiError.badRequest('Payload is not a valid workflow_run event');
  }

  // Missing means first attempt. Anything present must be a real attempt number, because
  // it ends up in a database filter.
  const runAttempt = run.run_attempt ?? 1;
  if (!Number.isInteger(runAttempt) || runAttempt < 1) {
    throw ApiError.badRequest('Payload has an invalid run_attempt');
  }

  // ?? so an explicit null run_started_at still falls back to created_at.
  const startedAt = toDate(run.run_started_at ?? run.created_at);
  const completedAt = toDate(run.updated_at);
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(completedAt.getTime())) {
    throw ApiError.badRequest('Payload has invalid timestamps');
  }
  if (startedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
    throw ApiError.badRequest('Payload has a run_started_at more than 24 hours in the future');
  }

  const durationSec = Math.max(0, Math.round((completedAt - startedAt) / 1000));

  return {
    runId: run.id,
    runAttempt,
    workflowName: run.name,
    branch: optionalString(run.head_branch, 'head_branch'),
    commitSha: run.head_sha,
    event: optionalString(run.event, 'event'),
    actor: optionalString(run.actor?.login, 'actor.login'),
    conclusion: optionalString(run.conclusion, 'conclusion'),
    status: normaliseStatus(run.conclusion),
    startedAt,
    completedAt,
    durationSec,
    htmlUrl: optionalString(run.html_url, 'html_url'),
  };
}

// Clock skew between GitHub and us is minutes, not days.
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

// Only ISO strings count. new Date(null), new Date(0) and new Date(true) are all "valid" epoch
// dates, which would store a 1970 run with a nonsense duration.
function toDate(value) {
  return typeof value === 'string' ? new Date(value) : new Date(NaN);
}

// Missing/null/empty becomes ''. Anything else must be a string, otherwise Mongoose throws a
// CastError that surfaces as a 500.
function optionalString(value, label) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') throw ApiError.badRequest(`Payload has an invalid ${label}`);
  return value;
}
